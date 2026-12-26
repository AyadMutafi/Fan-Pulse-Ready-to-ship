# MW1–15 historical evidence audit · 2026/27

| Research inventory | #57 | Expanded |
| --- | ---: | ---: |
| Direct Reddit comment links | 24 | 54 |
| Distinct pilot players | 13 | 17 |
| Pilot appearances with a mention | 17/317 | 36/317 |
| Comments with confirmed Day+1 eligibility | 0 | 0 |

All 15 weeks have at least one lead. MW10 has the widest coverage at four players. The additions were located in public match and post-match threads, opened at the individual comment and matched to pilot appearances. Fragments are lookup keys. Some refer to multiple players, officiating or injuries. The inventory is purposive, includes opposition supporters and has no representative sampling frame. It cannot validate Top 5 or XI rankings. The 54 unresolved rows are missing verified timing, not known late posts.

## Run on Node 24

- Inventory only (default, offline): `node scripts/audit-historical-reddit.mjs`
- Private approved exports: `node scripts/audit-historical-reddit.mjs listing.json timing.json`. The first argument is a Reddit Listing with t1 children. The second is optional. Without timing only the metadata check runs.
- Automatic lookup: `node scripts/audit-historical-reddit.mjs --live`. Use only with an approved no-cost Reddit agreement. Require the existing REDDIT_APPROVED=1, REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET and REDDIT_USER_AGENT plus REDDIT_NO_COST=1. The latter is an operator attestation, not a provider billing check. Do not set it for paid or unknown terms. The script makes one OAuth exchange and one bounded Reddit /api/info lookup (maximum 100 IDs, no retries). No X or Sportmonks calls.
- With EPL_REVIEWED_ROUNDS configured, live mode loads the FPL fixtures and bootstrap teams automatically. Alternatively supply `--live timing.json` to use only local timing. No scheduling or production writes. Keep exports and credentials private.
- Tests: `node --test tests/historical-reddit.test.mjs`.

## Timing contract

A trusted timing export contains `{ fixtures, teams, rounds }`. Use the complete 2026/27 FPL fixture array, bootstrap teams array and reviewed round payloads from EPL_REVIEWED_ROUNDS or WeeklyTiming. Each round has a week and a finishes object keyed by FPL fixture ID with actual UTC final whistles. Never estimate FT from scheduled kickoff. This audit conservatively defers irregular weeks outside ten distinct completed fixtures covering all 20 clubs.

The check joins the pilot club, opponent, fixture date and week to a unique fixture. It checks Reddit comment ID, community, parent thread, text fragment, author availability, removal/edit status and integer created_utc seconds. The window starts at that fixture's kickoff inclusive and ends at the shared deadline exclusive (latest actual FT in the round plus 24 hours). A missing, incomplete or still-open round stays unresolved. The CLI reports per-comment decisions and weekly counts. The checked-in inventory stays research-only. Even an in-window result needs stance review, author and text deduplication, and the production evidence gate before any replay.
