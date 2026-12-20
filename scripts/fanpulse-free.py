"""Read FanPulse's public aggregate ballots. No API keys or third-party requests."""
from datetime import datetime, timezone
import json
from time import sleep
from urllib.error import HTTPError
from pathlib import Path
from urllib.request import build_opener, HTTPRedirectHandler, Request

BASE = "https://fan-pulse-ready-to-ship.onrender.com"
MOODS = {"Thrilled", "Pleased", "Balanced", "Concerned", "Frustrated"}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def get(path):
    sleep(1.1)
    try:
        return request_json(path)
    except HTTPError as error:
        if error.code != 429:
            raise
        delay = int(error.headers.get("Retry-After", "60"))
        if not 1 <= delay <= 60:
            raise
        sleep(delay + 1)
        return request_json(path)


def request_json(path):
    request = Request(BASE + path, headers={"Accept": "application/json"})
    with build_opener(NoRedirect).open(request, timeout=20) as res:
        if res.headers.get_content_type() != "application/json":
            raise ValueError("Expected JSON")
        return json.loads(res.read(2_000_000))


def snapshot(fixture, read=get):
    path = f"/api/player-votes?fixture={fixture}&summary=1"
    data = read(path)
    if (data.get("source") != "FanPulse browser ballots" or data.get("fixture") != fixture
            or data.get("reviewed") is not False or data.get("season") != "2026-27"
            or type(data.get("provisional")) is not bool or not data.get("players")):
        raise ValueError("Unexpected source or season")
    rows = []
    for p in data["players"]:
        n, counts = p["ballots"], p["distribution"]
        if type(n) is not int or n < 0 or type(p["id"]) is not int:
            raise ValueError("Invalid count or player")
        if n < 20:
            if counts is not None:
                raise ValueError("Unexpected small sample")
        elif (not isinstance(counts, dict) or not set(counts).issubset(MOODS)
              or any(type(v) is not int or v < 0 for v in counts.values()) or sum(counts.values()) != n):
            raise ValueError("Inconsistent distribution")
        rows.append({k: p[k] for k in ("id", "name", "club", "ballots", "distribution")})
    if len({p["id"] for p in rows}) != len(rows):
        raise ValueError("Duplicate player")
    return {"sourceUrl": BASE + path, "retrievedAt": datetime.now(timezone.utc).isoformat(),
            **{k: data[k] for k in ("source", "season", "week", "fixture", "kickoff", "closesAt", "open", "reviewed", "provisional")},
            "players": rows}


def collect(folder, read=get):
    recent = read("/api/recent-matches?limit=50")
    fixtures = list(dict.fromkeys(m["fixtureId"] for m in recent["matches"]
                       if m.get("league") == "EPL" and m.get("status") == "completed"
                       and type(m.get("provisional")) is bool and type(m.get("fixtureId")) is int
                       and m["fixtureId"] > 0))
    if not fixtures:
        print("No eligible fixtures or ballots not deployed. Nothing collected.")
        return
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    failures = updated = 0
    for fixture in fixtures[:50]:
        try:
            row = snapshot(fixture, read)
            target = folder / f"2026-27-{fixture}.json"
            temp = target.with_suffix(".tmp")
            temp.write_text(json.dumps(row, ensure_ascii=False), encoding="utf-8")
            temp.replace(target)
            updated += 1
        except HTTPError as error:
            failures += 1
            print(f"Fixture {fixture}: HTTP {error.code}")
            if error.code == 429:
                break
        except (OSError, KeyError, TypeError, ValueError):
            failures += 1
        if failures >= 3:
            break
    print(f"Updated {updated}/{len(fixtures)} unreviewed fixture summaries. Errors: {failures}.")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    collect(Path.home() / ".fanpulse" / "community")
