# Weekly evidence review and heartbeat

## Weekly handoff

- D+0 and D+1. Keep the existing no-agent worker running. A successful Hermes dispatch only confirms launch. Check the private health file for completion, then check source errors and the timestamp of each checkpoint. Collection stops during sleep, power loss or network outages if Hermes is the only worker.
- For a missed round, set FP_PRIVATE_DIR to a private directory outside the checkout with the original checkpoint. Run `node scripts/free-monitor.mjs --mastodon 17`, then `node scripts/free-evidence.mjs 17`. The explicit week bypasses rolling scheduling, never the fixture window. The sampler includes its existing companion community readers. An exit of 1 requires inspecting partial reads. Do not discard the last valid checkpoint. The audit uses the checked-in MW17 fixture map only when Reddit access is approved. Never substitute a thread starter for a fan reply.
- D+1. A reviewer checks original permalinks, final whistle plus 24 hours, authors, duplicates, the participant and the direction of each opinion. Mastodon and community links remain discovery only. X and approved Reddit originals must pass the existing gates. A complete Top 5 needs five players. An XI requires a valid formation. Inadequate evidence means stop and record the deficit.
- D+1/2. Submit a reviewed edition through a separate PR with the audit totals. Obtain CEO sign-off before production changes. Never patch frozen rows or use the MW1–15 replay for later weeks. After deployment compare both the explicit week and latest board, coverage and season counts.

## Health checks

GET `/api/pipeline-status` reports current board availability plus last reviewed aggregate receipts. These timestamps are a snapshot, not a live connection to a private computer. `lastAttempt` is checkpoint start time. `lastSuccessfulScan` is the last recorded successful Mastodon sample with no recorded Mastodon failures, independent of other community errors. Null means unknown. A discovery receipt can change a label, never eligibility. Historical full times come from history-audit.json. The legacy archive marker applies to unrecovered MW1–15 only. A finished week with no exact time raises a timing alert immediately, never an estimated age. With a verified time the overdue alert starts strictly after 48 hours and clears on ranking.

Generate aggregate updates with `node scripts/scan-receipts.mjs "$FP_PRIVATE_DIR/2026-17.json" > /tmp/receipts.json` and compare with src/lib/scan-receipts.json before replacing it in a review branch. Never redirect into the input. Do not commit private checkpoints, author IDs or comment bodies. Keep a clean prior success across partial attempts.

## Next sprint scheduling design, disabled

Use two independent GitHub Actions jobs only after confirming zero billable usage. Give both read-only repository permissions and no production database credentials.

1. Every six hours run `node scripts/check-pipeline.mjs` on Node 24. A failed check should notify the CEO via GitHub Actions failure subscriptions. Test delivery before relying on it. The API lists all overdue weeks. The monitor acknowledges the already-known MW1–15 backlog and fails for later alerts, missing status or an unavailable endpoint.
2. During matchdays run the sampler every 30 minutes with a concurrency lock and a private persistent worker. For a hosted deployment, first implement a dedicated authenticated POST /api/cron sampler with a separate rotating secret, bounded queue and private checkpoint storage. Only accept scheduled windows and deduplicate by season, week and slot. No public artifacts. Publish aggregate receipts for human review, never editions. Until durable private storage, budget and explicit deployment approval are confirmed, keep the current Hermes worker. Do not call /api/cron/scan-epl-sentiment, which can spend money and update player data. No paid Render change is authorized.

## Reddit decision for the CEO

Keep [PR #70](https://github.com/AyadMutafi/Fan-Pulse-Ready-to-ship/pull/70) controls in place. Seek written zero-cost permission covering commercial club analytics, match threads in r/soccer and allowlisted club communities, and the intended use of public comments. MW16 relies on Reddit, so access could improve future coverage without guaranteeing a board. Process text privately and retain only permitted evidence links, short excerpts, pseudonymous deduplication keys, timestamps and stance for the approved duration. Require removal handling and explicit retention terms before enabling. If permission or cost is unclear keep collection off. See [Reddit access guidance](https://support.reddithelp.com/hc/en-us/articles/14945211791892-Developer-Platform-Accessing-Reddit-Data) and [Data API terms](https://redditinc.com/policies/data-api-terms).
