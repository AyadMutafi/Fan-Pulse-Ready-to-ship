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

Run commands in the same environment as Hermes. Native Windows uses PowerShell and Python 3.10+ via python. WSL users should run inside their Linux distribution with python3. Use a trusted checkout, Node 24+ and Git. No npm install, paid models, API keys or Render service are required. This separate worker never edits the production app. No scheduling occurs just by merging the PR.

1. Check `hermes cron create --help` for both `--no-agent` and `--script`. Stop if either is missing. A normal prompt job could cost tokens. Check `node -v`, `python --version` and `git --version`.
2. From a fresh checkout on the reviewed revision run `python scripts/hermes-fanpulse.py --install`. This copies the launcher and writes absolute Node and checkout paths under the current Hermes scripts directory. Keep the checkout in place. Inspect conflicting files instead of overwriting them. Use a dedicated checkout so unrelated changes are never automatically executed.
3. Using the path printed by the installer, run `python "$HOME/.hermes/scripts/fanpulse.py" --offline` then `python "$HOME/.hermes/scripts/fanpulse.py" --once`. The example assumes the default Hermes home. A live scan may take several minutes. Check ~/.fanpulse-review/health.json for finished and exitCode 0. Check summary.html for actual source status and coverage. A successful idle poll can have no matches. Keep index.html and JSON private.
4. Run `hermes gateway status`. If the gateway is absent run `hermes gateway install`, then `hermes gateway start` if stopped. Native Windows registers a logon task. WSL needs its own running gateway and Linux environment.
5. Check `hermes cron list` for duplicates, then run once:

    hermes cron create "every 15m" --no-agent --script fanpulse.py --deliver local --name fanpulse-free

6. Confirm with `hermes cron list`. Inspect health.json again after two intervals. The script starts a bounded background scan, so cron launch alone does not establish scan success. ExitCode 1 means a partial scan, timeout or error. One process holds the lock. Timeout is 780 seconds. Skip --watch when using cron. Pause with `hermes cron pause JOB_ID` and resume with `hermes cron resume JOB_ID`. Check the operating system logon task and gateway after reboot. No collection occurs during sleep, power-off or network outages. The job is local and independent of any separate model-backed Hermes conversations.

Official [script-only scheduling](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/guides/cron-script-only.md) and [gateway documentation](https://github.com/NousResearch/hermes-agent/blob/main/apps/docs/content/en/user-guide/messaging/index.md).

## Review checks

Mastodon expansion adds a bounded older page for full, in-window tags, two shared league feeds requiring the fixture tag, and direct public replies from at most one thread per match. Only fixed service hosts are contacted. No user-supplied URL is fetched. Search remains a sample. The lightweight local rules now recognize eight-language match phrases, and abstain on context conflicts, negations and common sarcasm markers. Revisited identical mentions are rescored. Prior unseen checkpoint rows keep their previous suggestions. Start a clean private directory for like-for-like comparisons.

Use `node scripts/review-benchmark.mjs` with JSON on stdin from the existing fan-corpus.py procedure. Only use authorized local copies and full-body hash matches. Counts compare the PR #73 agreement baseline against the local candidate. Provisional forum labels are discussion-level, cannot validate player attribution and are not independent annotations. The two development/replay samples used the first three and next six accessible manifest pages per language, respectively, excluding changed or missing bodies. Only six languages yielded matching records. Eight-language example tests run with `node --test tests/free-football.test.mjs`. Test the launcher without network or inference with `python tests/test_free_hermes.py`.
