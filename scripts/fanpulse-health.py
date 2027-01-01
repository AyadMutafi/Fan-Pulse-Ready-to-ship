"""Standalone Hermes launch check. Python standard library and system curl only."""
from datetime import datetime, timezone
from pathlib import Path
import json
import subprocess
import tempfile
import time

BASE = "https://fan-pulse-ready-to-ship.onrender.com/api/"
STOP = datetime(2027, 1, 9, tzinfo=timezone.utc)
PRIVATE = Path.home() / ".fanpulse-review"


def measure(directory, run=subprocess.run):
    # Record the first request and the health request separately. Connection
    # reuse is an observation, never an assumption about a visitor's latency.
    args = ["curl", "-q", "-sS", "--max-time", "55", "--connect-timeout", "10",
            "-H", "Cache-Control: no-cache", "-w",
            "%{response_code} %{time_starttransfer} %{time_pretransfer} %{num_connects}\\n"]
    stamp = str(int(time.time()))
    for endpoint in ("pipeline-status", "health"):
        args.extend(["-o", str(directory / endpoint), BASE + endpoint + "?launch=" + stamp])
    result = run(args, capture_output=True, text=True, timeout=115, check=False)
    records = {}
    for name, line in zip(("pipeline", "health"), result.stdout.splitlines()):
        status, ttfb, setup, connections = line.split()
        records[name] = dict(status=int(status), ttfb=float(ttfb), setup=float(setup),
                             connections=int(connections))
    for name, path in (("pipeline", "pipeline-status"), ("health", "health")):
        try:
            payload = json.loads((directory / path).read_text(encoding="utf-8"))
            row = records[name]
            if name == "pipeline":
                row["ok"] = row["status"] == 200 and isinstance(payload["alerts"], list)
                if row["ok"]:
                    row["alertCount"] = len(payload["alerts"])
            else:
                server = datetime.fromisoformat(payload["timestamp"].replace("Z", "+00:00"))
                row["ok"] = (row["status"] == 200 and payload["status"] == "ok"
                             and abs(time.time() - server.timestamp()) < 120)
                row["serverTime"] = server.isoformat()
                row["dbLatencyMs"] = payload.get("dbLatencyMs")
        except (ValueError, TypeError, KeyError, OSError, AttributeError):
            records.setdefault(name, {})["ok"] = False
    return records


def tick(now, root=PRIVATE, probe=measure):
    if now >= STOP:
        return
    record = {"started": now.isoformat()}
    try:
        with tempfile.TemporaryDirectory() as tmp:
            record.update(probe(Path(tmp)))
        if not all(record[k]["ok"] for k in ("pipeline", "health")):
            record["error"] = "invalid or unavailable response"
    except Exception as exc:
        record["error"] = type(exc).__name__
    try:
        root.mkdir(mode=0o700, parents=True, exist_ok=True)
        with (root / "launch-health.jsonl").open("a", encoding="utf-8") as f:
            f.write(json.dumps(record) + "\n")
    except OSError:
        print("FanPulse health log unavailable")
    if "error" in record:
        print("FanPulse check failed:", record["error"])


if __name__ == "__main__":
    tick(datetime.now(timezone.utc))
