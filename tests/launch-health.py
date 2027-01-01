import json
import runpy
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

module = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/fanpulse-health.py"))


class LaunchTest(unittest.TestCase):
    def test_measurements(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            def run(args, **options):
                self.assertEqual(sum("onrender.com/api/" in arg for arg in args), 2)
                (root / "pipeline-status").write_text('{"alerts":[]}')
                (root / "health").write_text(json.dumps({
                    "status":"ok", "timestamp":datetime.now(timezone.utc).isoformat()}))
                return SimpleNamespace(stdout="200 4.21 3.0 1\n200 0.4 0.0 0\n")
            record = module["measure"](root,run)
            self.assertEqual(record["pipeline"]["ttfb"],4.21)
            self.assertTrue(record["health"]["ok"])
            self.assertEqual(record["health"]["ttfb"],0.4)

    def test_nonfatal_failure_and_expiry(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            def fail(_):
                raise OSError("sensitive")
            stop = module["STOP"]
            module["tick"](stop-timedelta(minutes=14),root,fail)
            module["tick"](stop,root,fail)
            entry = json.loads((root/"launch-health.jsonl").read_text())
            self.assertEqual(entry["error"],"OSError")

    def test_reject_stale_health(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root/"health").write_text('{"status":"ok","timestamp":"2020-01-01T00:00:00Z"}')
            bad = module["measure"](root,lambda *a,**k:SimpleNamespace(stdout="503 4.0 3.0 1\n200 0.4 0.0 0\n"))
            self.assertFalse(bad["pipeline"]["ok"])
            self.assertFalse(bad["health"]["ok"])


if __name__ == "__main__":
    unittest.main()
