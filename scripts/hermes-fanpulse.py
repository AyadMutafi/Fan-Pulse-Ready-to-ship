"""Install or launch the private scanner. Standard library only. No model or shell."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone

HOME = Path(os.environ.get("HERMES_HOME") or Path.home() / ".hermes").expanduser().resolve()
HERE = Path(__file__).resolve()
PRIVATE = Path.home() / ".fanpulse-review"


def install():
    node = shutil.which("node")
    if not node or int(subprocess.check_output([node, "-p", "process.versions.node.split('.')[0]"])) < 24:
        raise SystemExit("Node 24+ required in the Hermes environment")
    worker = HERE.with_name("free-monitor.mjs")
    if not worker.exists():
        raise SystemExit("Run --install from the repository")
    target = HOME / "scripts" / "fanpulse.py"
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists() and target.read_bytes() != HERE.read_bytes():
        raise SystemExit("Another fanpulse.py exists. Inspect it before installing.")
    if not target.exists():
        with target.open("xb") as f:
            f.write(HERE.read_bytes())
    config = target.with_suffix(".json")
    values = {"worker": str(worker), "node": node, "private": str(PRIVATE)}
    if config.exists() and json.loads(config.read_text()) != values:
        raise SystemExit("Existing fanpulse.json differs. Check its checkout path.")
    if not config.exists():
        with config.open("x", encoding="utf8") as f:
            json.dump(values, f)
    print("Installed", target)
    print("Dashboard", PRIVATE / "summary.html")


def scan(cfg, offline):
    output = Path(cfg["private"])
    output.mkdir(mode=0o700, parents=True, exist_ok=True)
    # OS releases the lock even after crashes. Do not start concurrent scan writers.
    with (output / "scan.lock").open("a+b") as handle:
        try:
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            return 0
        worker = Path(cfg["worker"])
        env = {k: os.environ[k] for k in ("PATH", "HOME", "USERPROFILE", "SystemRoot", "TEMP", "TMP") if k in os.environ}
        if not offline:
            for name in ("FP_YOUTUBE_KEY", "FP_YOUTUBE_READ_TOKEN", "FP_ALERT_WEBHOOK_URL", "FP_REVIEWED_DIR"):
                if os.environ.get(name):
                    env[name] = os.environ[name]
        env["FP_PRIVATE_DIR"] = str(output)
        status = {"started": datetime.now(timezone.utc).isoformat(), "offline": offline}
        path = output / "health.json"
        def save():
            with tempfile.NamedTemporaryFile(mode="w", dir=output, delete=False) as f:
                json.dump(status, f)
            os.replace(f.name, path)
        save()
        try:
            result = subprocess.run([cfg["node"], str(worker), "--offline" if offline else "--mastodon"],
                                    cwd=worker.parent.parent, env=env, timeout=780,
                                    capture_output=True, text=True)
            code = result.returncode
        except (OSError, subprocess.TimeoutExpired):
            code = 1
        status.update(finished=datetime.now(timezone.utc).isoformat(), exitCode=code)
        save()
        if code:
            print("Partial or failed scan. Check the local dashboard and health.json.")
        return code


if __name__ == "__main__":
    if sys.argv[1:] == ["--install"]:
        install()
    elif sys.argv[1:] in (["--once"], ["--offline"]):
        sys.exit(scan(json.loads(HERE.with_suffix(".json").read_text()), "--offline" in sys.argv))
    elif len(sys.argv) == 1:
        # Keep slow network reads out of the cron script timeout. Only one bounded
        # child runs, with no inherited stdout, agent session or provider keys.
        opts = ({"creationflags": subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP}
                if os.name == "nt" else {"start_new_session": True})
        subprocess.Popen([sys.executable, str(HERE), "--once"], stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **opts)
    else:
        sys.exit("Use --install, --offline, --once or no arguments")
