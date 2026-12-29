"""Exercise the installed script outside the checkout without calling a provider."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest

ROOT = Path(__file__).resolve().parents[1]


class Worker(unittest.TestCase):
    def test_private_install_and_heartbeat(self):
        with tempfile.TemporaryDirectory() as folder:
            home = Path(folder)
            env = dict(os.environ, HOME=folder, USERPROFILE=folder,
                       HERMES_HOME=str(home / ".hermes"), OPENROUTER_API_KEY="test-only")
            def run(script, *args):
                subprocess.run([sys.executable, str(script), *args], cwd=home, env=env,
                               check=True, timeout=25)
            installer = ROOT / "scripts/hermes-fanpulse.py"
            run(installer, "--install")
            run(installer, "--install")
            job = home / ".hermes/scripts/fanpulse.py"
            run(job, "--offline")
            output = home / ".fanpulse-review"
            self.assertTrue((output / "summary.html").is_file())
            heartbeat = output / "health.json"
            self.assertTrue(json.loads(heartbeat.read_text())["offline"])
            config = job.with_suffix(".json")
            settings = json.loads(config.read_text())
            mock = home / "scripts" / "fake-worker.mjs"
            mock.parent.mkdir(parents=True)
            mock.write_text("""
              import {appendFileSync} from 'node:fs'
              if(process.env.OPENROUTER_API_KEY||process.argv[2]!=='--mastodon') process.exit(2)
              appendFileSync(process.env.FP_PRIVATE_DIR+'/runs','x')
              await new Promise(resolve=>setTimeout(resolve,1500))
            """)
            settings["worker"] = str(mock)
            config.write_text(json.dumps(settings))
            run(job)
            run(job)
            for _ in range(100):
                state = json.loads(heartbeat.read_text())
                if not state["offline"] and "finished" in state:
                    break
                time.sleep(.1)
            self.assertFalse(state["offline"])
            self.assertEqual(state["exitCode"], 0)
            self.assertEqual((output / "runs").read_text(), "x")


if __name__ == "__main__":
    unittest.main()
