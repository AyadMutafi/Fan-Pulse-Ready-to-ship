from pathlib import Path
import runpy
import json
import tempfile
import unittest

collector = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/fanpulse-free.py"))


class FreeBallot(unittest.TestCase):
    def test_replace_not_accumulate(self):
        row = dict(id=1, ballots=20, club="ARS", name="Test", distribution={"Balanced": 20}, private="hidden")
        match = dict(league="EPL", status="completed", fixtureId=7, provisional=False)

        def read(path):
            if "recent-matches" in path:
                return {"matches": [match, match, dict(match, fixtureId=9, provisional=True)]}
            self.assertEqual(path, "/api/player-votes?fixture=7&summary=1")
            return dict(source="FanPulse browser ballots", fixture=7, season="2026-27", week=1, reviewed=False,
                        open=True, kickoff="2026-08-20", closesAt="2026-08-27", players=[row])

        with tempfile.TemporaryDirectory() as folder:
            for _ in range(2):
                collector["collect"](Path(folder), read)
            files = list(Path(folder).glob("*.json"))
            self.assertEqual(len(files), 1)
            player = json.loads(files[0].read_text())["players"][0]
            self.assertEqual(player["ballots"], 20)
            self.assertNotIn("private", player)
            row["ballots"] = 19
            with self.assertRaises(ValueError):
                collector["snapshot"](7, read)


if __name__ == "__main__":
    unittest.main()
