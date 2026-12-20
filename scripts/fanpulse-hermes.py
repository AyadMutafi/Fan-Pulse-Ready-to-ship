"""Hermes no-agent entry point. No network until an explicit local pilot is enabled."""
import json
import os
from pathlib import Path
import subprocess
import sys


def main():
    home = Path.home() / ".fanpulse"
    config = home / "pilot.json"
    if not config.exists():
        print("FanPulse inactive. No private pilot configuration.")
        return 0
    settings = json.loads(config.read_text(encoding="utf-8-sig"))
    if settings.get("enabled") is not True:
        print("FanPulse pilot paused.")
        return 0
    token = os.environ.get("X_BEARER_TOKEN", "").strip()
    if not token:
        print("FanPulse paused. No X_BEARER_TOKEN in script environment.")
        return 1
    cap = settings.get("requestCap")
    if type(cap) is not int or cap < 1:
        print("FanPulse paused. Missing positive request cap.")
        return 1
    root = Path(settings["checkout"])
    entry = root / "scripts" / "x-pilot.mjs"
    if not root.is_absolute() or not entry.is_file():
        print("FanPulse paused. Check the local project path.")
        return 1
    private = home / "assignments"
    private.mkdir(mode=0o700, exist_ok=True)
    if not any(private.glob("*.assignment")):
        print("FanPulse paused. No player assignments.")
        return 0
    env = {k: os.environ[k] for k in ("PATH", "SystemRoot", "HOME", "USERPROFILE", "TEMP", "TMP") if k in os.environ}
    env.update(X_BEARER_TOKEN=token, FANPULSE_PRIVATE_DIR=str(private), FANPULSE_REQUEST_CAP=str(cap))
    return subprocess.run(["node", str(entry), "collect"], env=env, check=False).returncode


if __name__ == "__main__":
    sys.exit(main())
