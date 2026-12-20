# FanPulse pilot on Windows or WSL

## First connection

Use the same environment where Hermes runs. Download the reviewed branch and extract it locally. Install [Node.js 24 LTS](https://nodejs.org/en/download) in that environment. No npm install or web server is needed. Open a terminal in the extracted project folder.

1. Create a FanPulse app in the [X Developer Console](https://developer.x.com/). Use app-only read access. Buy credits, set a spending limit and check the current [read price](https://docs.x.com/x-api/getting-started/pricing). Retrieve the app Bearer Token under Keys and Tokens.
2. Run `node scripts/x-pilot.mjs` for an offline check. The token can be absent at this step.
3. In Windows PowerShell run `.\scripts\check-x.ps1`. In WSL run `bash scripts/check-x.sh`. Use only one command. Review the script and follow local execution policy. Confirm YES to authorize exactly one recent-search request for up to ten Premier League posts. Paste the token only into the hidden local prompt. It is not saved by this check.
4. Record only the success count or HTTP code. Never send token values, cookies, post bodies, credentials or screenshots of secret settings. A successful check with zero results means API access worked but no sample was returned. The test never publishes or contributes to a score.

## Hermes scheduled run

Only proceed with a separately approved pilot budget. The one-time check never enables a schedule. An offline or sleeping PC cannot run collection. Keep the Hermes gateway running through both capture windows. Use a dedicated account or profile with private files and a trusted checkout of the reviewed commit.

- Copy scripts/fanpulse-hermes.py into the active Hermes profile's scripts directory (normally ~/.hermes/scripts). Node 24 must be on the gateway PATH. Follow the [Hermes script credential instructions](https://hermesagent.com/docs/user-guide/features/cron) to permit X_BEARER_TOKEN for the script. Use a local secret store and avoid pasting the token into Hermes chat.
- Create ~/.fanpulse/pilot.json in that user's home directory. Keep enabled false until you have checked the roster, billing limit and availability. Use the absolute checkout location, for example C:/Users/YourName/FanPulse on Windows or /home/yourname/FanPulse on WSL.

```json
{"enabled":false,"checkout":"C:/Users/YourName/FanPulse","requestCap":2}
```

- Use the [editorial runbook](fan-signal-operations.md) for one approved assignment per player in ~/.fanpulse/assignments. Ignore the alternate shell loop when using Hermes. Never run both collectors. Use the assignment naming convention PLAYER-WEEK.assignment. The probe itself supplies no assignments.
- Run the copied Python script manually with the disabled configuration first. Expect a paused message. After authorization enable the pilot and use `hermes cron create "every 1h" --no-agent --script fanpulse-hermes.py --name "FanPulse private pilot"`. Check status in Hermes and verify a completed slot on disk. Set enabled false to pause.
- The cap is cumulative across invocations in that directory. Each attempted page reserves one request for up to 100 reads, including failures. Two requests allow at most 200 returned posts, not necessarily two completed windows. At the current listed rate that is up to USD 1 in post reads. A truncated slot earns no rating. Never delete the .requests ledger to continue. After interrupted execution confirm no worker is active before removing a stale .running directory. A new cap or a new directory requires a fresh budget decision. The X console spending limit is the account-level safeguard.
- Retain reviewed evidence privately. No background script writes to the public app. Apply the 20-post, 10-author and 75% coverage gates for each player separately. Review eligible players across positions before choosing the two XIs. The public fan pitch requires eleven distinct evidence-backed players. Only a separate approved edition can go live.
