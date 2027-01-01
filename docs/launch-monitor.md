# Free launch monitoring

Two independent checks use the public API. Neither needs a model, a paid
Render job, a database credential or a change to voting or rankings.

## Launch week on the existing Hermes machine

Keep Hermes awake and online. After CTO review and merge, run in PowerShell
with Node 24 and the same Hermes profile that runs fanpulse-free.

```powershell
Set-Location "$HOME\FanPulse-Hermes"
git switch main
git pull --ff-only
node scripts/install-launch.mjs
hermes cron list
```

If the checkout has local changes, preserve them before switching branches.
The installer looks in HERMES_HOME, then the Windows LocalAppData Hermes
profile or ~/.hermes on other systems. It checks for the existing fanpulse.json.
It refuses duplicate jobs and a conflicting launcher. The original social
scan is unchanged. The separate fanpulse-launch-health job runs every
14 minutes with --no-agent and no missed-run replay or jitter. It ends
after at most 720 runs. The script stops making requests on 9 January 2027
at 00:00 UTC even if the job starts late. Pause it sooner on upgrade.

```powershell
hermes cron pause JOB_ID
Get-Content "$HOME\.fanpulse-review\launch-health.jsonl" -Tail 3
```

Use the launch job ID shown by hermes cron list. Keep the older fanpulse-free
job running. Each run uses system curl to read pipeline status and health in
order. It records both TTFBs in seconds, connection counts, setup time,
current server time and database latency. A health response must be HTTP 200,
report ok and have a timestamp within two minutes of the worker clock.
A reused connection can make the second request faster. Only the first
request reflects connection setup. For a warm-health pass, inspect three
successive health entries with ok=true and ttfb below 2, at least 780 seconds
apart. Preserve failures in the log. A missed tick or a sleeping computer
can let the free service spin down.

## Hourly email independent of Hermes

One operator should own a single private [Apps Script project](https://script.google.com/home/projects/create).
Paste [fanpulse-email.gs](../scripts/fanpulse-email.gs) into Code.gs, save,
select installFanPulseAlerts and click Run. Approve the Google permissions
for sending email, fetching the public API and managing the trigger.
No public web app, stored password or inbox access is required. Leave the
optional FP_ALERT_WEBHOOK_URL unset if email is the only destination.

Installation runs the first check immediately. Check Executions for a send
and verify receipt at fanpluse.founder@gmail.com. Look for MW17 only if it
remains overdue. The first digest lists all currently overdue weeks, then
only new entries into unranked-over-48h. Running installation again uses
the same trigger and saved state. Recovery re-arms a week. A failed send
or exhausted quota is logged and retried on the next hourly check. A failure
between mail submission and saving the receipt can cause a duplicate. A
successful submission does not prove inbox delivery. Run stopFanPulseAlerts
to remove only this project's FanPulse trigger. The email check continues
after launch week and makes one hourly request.

## Offline regression checks

```sh
node --test tests/launch-ops.test.mjs tests/pipeline-alerts.test.mjs
python tests/launch-health.py
```

[Render free compute](https://render.com/docs/free) shares 750 monthly instance
hours across the workspace. A week of continuous operation consumes up to
168 hours for this service. Check workspace usage before running other services.
