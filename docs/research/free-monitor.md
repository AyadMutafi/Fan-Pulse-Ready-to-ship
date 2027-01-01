# Matchday collection monitor

This separate Node 24 worker runs on an existing private machine. No cloud runner, billing, API key, Render restart or Turso write is needed. Run one process per private directory. Nothing starts automatically on deployment.

- Run `node scripts/free-monitor.mjs --offline` for a local report from the checkout and existing checkpoints.
- Run `node scripts/free-monitor.mjs --mastodon 17` for one sample or `node scripts/free-monitor.mjs --mastodon --watch` for rolling collection every 15 minutes after each scan. The process must stay running. Stop with Ctrl+C. Without a platform flag only the sports feeds are read.
- Use source switches only where operator permissions and terms allow. [Mastodon public tags](https://docs.joinmastodon.org/methods/timelines/) sample one instance. Optional --bluesky searches public posts only. It returned 403 in our probe. No credential or proxy fallback. HTTP 401/403/429 stops that source for the scan. YouTube, forums and Reddit remain off pending permission. X links from mirrors stay separate. The collector never queries X. No commercial reuse clearance is implied.
- Check ~/.fanpulse-review/index.html locally. summary.html excludes source links. FP_PRIVATE_DIR overrides the destination outside the checkout. Keep it private and off shared drives. Only per-week review files contain source URLs and pseudonymous fingerprints. No post text is persisted. Checkpoints expire after 14 days without a refresh on a subsequent run. Remove the private outputs after review. Never serve them from the app.
- Optional aliases.json in that directory maps FPL IDs such as fpl-12 to arrays of reviewed nicknames or transliterations. Existing FPL names, accent folding and script variants are refreshed each run. The live matcher tests both squads for ambiguity and requires fixture minutes. The offline sample uses the original appearance-based matcher.
- Optional FP_DISCOVERY_CACHE points to the trusted private history-discovery cache (b, f, lN, mN-TAG, cN-TAG). Replay uses the checked-in MW1–15 deadlines. Omit this variable on a live worker. Never commit caches. Stored evidence counts in the dashboard are bundled inputs only. App ballots are separate.

## Interpretation

The worker checks fixtures started in the last 72 hours across week boundaries. It queries bounded fixture and club tag pages per selected source. It samples again until a successful post-cutoff scan. Rounds with long postponements or a machine outage may need a separate re-scan. Timings require matching completed fixtures and ESPN final events for the whole week. Unconfirmed times never authorize publication. Prior provisional rows outside the verified cutoff are removed. No historical lock is changed.

Model suggestions require agreement between the offline lexicon and football classifier. Abstentions, linked originals and player matches are research data only. Verify source identity, content, timestamp, fixture relevance and rights before any later promotion. No automated promotion exists here. The app accepts only its existing evidence types. Sample counts measure discovery, not representative opinions. Club tags may include unrelated matches. Repeated observations, copy and author caps are diagnostics. A source failure can leave older results on screen, so check last success and partial status.

Run `node --test tests/{free-monitor,history-discovery,history-replay,fan-language,player-coverage,day-one,fan-rating,social-week}.test.mjs` in Bash. Test records are synthetic and stay in memory.

## Hermes on Windows, script-only

Use the terminal and profile that own the collection job. Native Windows PowerShell needs Git and Node 24 or newer. Hermes supplies its own Python for scheduled scripts. No separate Python installation, npm install or model key is required. Keep a dedicated checkout in place.

1. Run `node -v` and check `hermes cron create --help` for `--no-agent` and `--script`.
2. In the repository root run `node scripts/install-hermes.mjs`. Confirm the printed scripts directory belongs to the intended Hermes profile. The installer records absolute paths and stops on conflicting files.
3. Optionally run `node scripts/free-monitor.mjs --mastodon` once for an immediate scan. Wait for it to finish before scheduling. Open `$HOME/.fanpulse-review/summary.html` for coverage. Only the scheduled launcher writes health.json. Keep the private directory outside the repository.
4. Run `hermes gateway status`. If the gateway is absent run `hermes gateway install`, then `hermes gateway start` if stopped. Native Windows registers a logon task. WSL needs its own running gateway and Linux environment.
5. Check `hermes cron list` for duplicates, then run once:

    hermes cron create "every 15m" --no-agent --script fanpulse.py --deliver local --name fanpulse-free

6. Confirm with `hermes cron list`. Inspect health.json again after two intervals. The script starts a bounded background scan, so cron launch alone does not establish scan success. ExitCode 1 means a partial scan, timeout or error. One process holds the lock. Timeout is 780 seconds. Skip --watch when using cron. Pause with `hermes cron pause JOB_ID` and resume with `hermes cron resume JOB_ID`. Check the operating system logon task and gateway after reboot. No collection occurs during sleep, power-off or network outages. The job is local and independent of any separate model-backed Hermes conversations.

Official [script-only scheduling](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/guides/cron-script-only.md) and [gateway documentation](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/messaging/index.md).

## Review checks

Mastodon expansion adds a bounded older page for full, in-window tags, two shared league feeds requiring the fixture tag, and direct public replies from at most one thread per match. Only fixed service hosts are contacted. No user-supplied URL is fetched. Search remains a sample. The lightweight local rules now recognize eight-language match phrases, and abstain on context conflicts, negations and common sarcasm markers. Revisited identical mentions are rescored. Prior unseen checkpoint rows keep their previous suggestions. Start a clean private directory for like-for-like comparisons.

Use `node scripts/review-benchmark.mjs` with JSON on stdin from the existing fan-corpus.py procedure. Only use authorized local copies and full-body hash matches. Counts compare the PR #73 agreement baseline against the local candidate. Provisional forum labels are discussion-level, cannot validate player attribution and are not independent annotations. The two development/replay samples used the first three and next six accessible manifest pages per language, respectively, excluding changed or missing bodies. Only six languages yielded matching records. Eight-language example tests run with `node --test tests/free-football.test.mjs`. Test the launcher without network or inference with `python tests/test_free_hermes.py`.

## Optional offline inference

From the updated checkout with Node 24, run these once in PowerShell. The model download uses the existing pinned revision and checksums.

    npm ci --prefix scripts/football-ml --ignore-scripts --no-audit --no-fund
    node scripts/football-ml/weights.mjs "$HOME/.fanpulse-review/model"

Keep the default profile's fanpulse-free no-agent job. The monitor detects the model directory automatically. Rename the model directory out of the way to revert to rules. Incomplete or corrupt weights cause a failed scan. The application never imports the private queue. Model agreement is an internal review suggestion only. Check target means that a confident overall reaction lacks a compatible player cue. Revisit links before attributing any opinion. No raw text is saved by the monitor. Extra supporter tags and early samples on busy feeds increase the number of public reads. Historical rounds outside the 72-hour scan window need an explicit week argument.

## Supporter reply discovery after #76

The scheduled Mastodon scan now samples 17 shared football tags alongside club tags. It ranks public discussion starters by reply volume and follower count within each fixture and reads up to three public threads per fixture. The ranking is relative to the sample. It does not establish account identity or fan status. The collector uses the same fixed host, honours source failures and does not fetch linked X posts.

The dashboard counts distinct public direct replies from other accounts in the latest scan after filtering for public visibility, edits, sensitivity, bots and the time window. Post-match counts require the verified fixture finish and the exclusive weekly Day+1 deadline. Language comes from source metadata. Missing languages remain visible at zero. Reply totals can overlap other leads. The private player queue still requires an explicit name in the reply and applies author and duplicate caps. Only counts survive for replies without a player. All discovery is review only.

For the MW17 replay, the original 46 candidates remained 46. Of 13 direct replies in 16 threads, 7 were after full time. All 13 were tagged English. No production rating changes. Automated checks simulate all eight language codes separately from the live counts.

### Optional overdue-week webhook

The existing Hermes no-agent scan runs the alert check alongside the rolling
Mastodon pass. Leave FP_ALERT_WEBHOOK_URL unset to disable it completely.
Configure this private HTTPS value in the environment of the **Hermes worker**
and restart that worker. Never paste it into GitHub, chat, the browser bundle
or the Render web service. Use a receiver that accepts JSON and returns 2xx.
There is no email provider, new schedule, subscription or model call.

After merging, update the existing checkout with git pull --ff-only. On Windows
the installed launcher is a copy. Confirm the scripts folder using the active
Hermes profile. For the default Windows profile, check the diff before replacing
the launcher. Keep fanpulse.json and the existing scheduled job.

```powershell
Set-Location "$HOME\FanPulse-Hermes"
$launcher = Join-Path $env:LOCALAPPDATA 'hermes\scripts\fanpulse.py'
git diff --no-index -- $launcher scripts/hermes-fanpulse.py
# Only after confirming the expected environment allowlist change
Copy-Item $launcher "$launcher.before-alerts"
Copy-Item scripts/hermes-fanpulse.py $launcher
hermes cron run 55fc998ae023
```

One online scan reads the public /api/pipeline-status endpoint. Offline scans
and manual week replays skip delivery. The first enabled scan groups all current
unranked-over-48h weeks into one POST. The body contains id, season, reason,
weeks, statusUrl and text. The private pipeline-alerts-SEASON.json file remembers
delivered weeks across restarts. A resolved week can alert again if it re-enters.
Keep one worker and its existing scan.lock. Deleting the state file resets deduplication.

An unsuccessful POST leaves the batch pending with a one-hour retry delay.
Deduplicate the Idempotency-Key header at the receiver for ambiguous network
failures. A changed batch gets a fresh key. See last-alert-error.json in
the private review directory for the last failure and timestamp. No URL or
post text is logged. A sleeping or disconnected Hermes machine cannot send alerts.
Test with node --test tests/pipeline-alerts.test.mjs before enabling delivery.
