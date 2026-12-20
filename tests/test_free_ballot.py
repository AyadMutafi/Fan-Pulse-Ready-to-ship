from pathlib import Path
import runpy
import json
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

collector = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/fanpulse-free.py"))


class FreeBallot(unittest.TestCase):
    def test_pilot_window_includes_nine_provisional_results(self):
        fixtures = list(range(151, 160)) + list(range(110, 151))
        seen = []

        def read(path):
            if "recent-matches" in path:
                return {"matches": [dict(league="EPL", status="completed", fixtureId=f,
                                         provisional=f >= 151) for f in fixtures]}
            f = int(path.split("=")[1].split("&")[0])
            seen.append(f)
            return dict(source="FanPulse browser ballots", fixture=f, season="2026-27",
                        provisional=f >= 151, week=16 if f >= 151 else 15, reviewed=False,
                        open=True, kickoff="2026-12-19", closesAt="2026-12-26",
                        players=[dict(id=1, name="QA", club="ARS", ballots=0, distribution=None)])

        with tempfile.TemporaryDirectory() as folder:
            collector["collect"](Path(folder), read)
            self.assertEqual(seen, fixtures)
            self.assertEqual(len(list(Path(folder).glob("*.json"))), 50)

    def test_rate_limit_retries_once(self):
        calls = []
        error = HTTPError("test", 429, "slow down", {"Retry-After": "6"}, None)

        def limited(path):
            calls.append(path)
            raise error

        delays = []
        with patch.dict(collector["get"].__globals__, request_json=limited, sleep=delays.append):
            with self.assertRaises(HTTPError):
                collector["get"]("/test")
        self.assertEqual(delays, [1.1, 7])
        self.assertEqual(calls, ["/test", "/test"])

    def test_replace_not_accumulate(self):
        row = dict(id=1, ballots=20, club="ARS", name="Test", distribution={"Balanced": 20}, private="hidden")
        match = dict(league="EPL", status="completed", fixtureId=7, provisional=False)

        def read(path):
            if "recent-matches" in path:
                return {"matches": [match, match, dict(match, fixtureId=9, provisional=True), dict(match, fixtureId=10, status="live")]}
            fixture = int(path.split("=")[1].split("&")[0])
            self.assertIn(fixture, (7, 9))
            return dict(source="FanPulse browser ballots", fixture=fixture, provisional=fixture == 9, season="2026-27", week=1, reviewed=False,
                        open=True, kickoff="2026-08-20", closesAt="2026-08-27", players=[row])

        with tempfile.TemporaryDirectory() as folder:
            for _ in range(2):
                collector["collect"](Path(folder), read)
            files = list(Path(folder).glob("*.json"))
            self.assertEqual(len(files), 2)
            self.assertTrue(json.loads((Path(folder) / "2026-27-9.json").read_text())["provisional"])
            player = json.loads(files[0].read_text())["players"][0]
            self.assertEqual(player["ballots"], 20)
            self.assertNotIn("private", player)
            row["ballots"] = 19
            with self.assertRaises(ValueError):
                collector["snapshot"](7, read)


if __name__ == "__main__":
    unittest.main()
