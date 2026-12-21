# FanPulse vote storage cutover

The Render SQLite file still holds fixtures, transfer reports and other app data. Only player ballots, club votes and transfer votes use the dedicated Turso database. The existing local backup script does not back up Turso. Use a separate database per environment.

## Before merging

1. Keep the current deployment running. Coordinate a voting pause and confirm the source totals at cutover. A Render Free service can lose its file on spin-down, restart or deploy. Saving environment changes with a deploy can trigger this too.
2. Preserve a consistent SQLite snapshot with the SQLite backup API if available. Protect it like a credential. The current free service lacks shell access and the Docker image omits the old backup script. If there are votes and no export, stop and tell the owner. Public aggregates cannot reproduce the ballots. Never import votes from snapshots of counts.
3. Create a dedicated empty Turso Free database near Singapore. Use a database-scoped token. Keep the token in a secret manager. On a trusted workstation with Node 24, install dependencies and run npx prisma generate. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN privately in the process environment. Run node scripts/setup-votes.mjs /absolute/path/to/offline.db against the offline copy. The one-time import checks counts within a transaction and refuses existing tables. It expects the current three vote models and TransferSaga. Stop on any error or count discrepancy.
4. Only for a confirmed empty source, run node scripts/setup-votes.mjs --empty or execute prisma/votes.sql once in the empty database console. Never run both. Confirm all three tables exist.
5. Store TURSO_DATABASE_URL and TURSO_AUTH_TOKEN as server secrets on the Render web service using Save only. Leave DATABASE_URL unchanged. Do not expose credentials in the client, logs, chat or commits. Ensure the health check path is /api/health. Confirm CTO review and owner merge only after preparation.

## Verification and recovery

Check GET /api/health for status ok and voteStorage turso. Compare protected diagnostic counts with the source. Verify existing choices and summaries. Use a separate staging database for test votes, replace the app instance and confirm all choices, including a transfer with a regenerated local saga ID. Edit and confirm one record remains. Never submit synthetic production votes.

Production refuses local fallback. For outages or quota issues, pause collection, check credentials and provider status, and recover the same database. Roll back only to code supporting durable storage. Keep independent encrypted exports using the provider export tool, test restore into an isolated database, monitor usage and rotate tokens before expiry. The transfer key follows the existing player name and destination code constraint. Changes to either require an explicit remapping review.
