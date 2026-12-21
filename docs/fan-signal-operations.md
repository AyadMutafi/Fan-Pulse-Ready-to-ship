# FanPulse evidence and release checks

## Transfer reports

The reviewed set starts empty. Discovery supplies candidates only. An editor opens the original report, checks the named Tier 1 journalist, date, clubs, fee, player and current status (including any resolution), then lists the exact approved URLs in the server variable REVIEWED_TRANSFER_URLS, separated by whitespace. Restart to apply changes. Remove approvals when claims change or links disappear. The database still holds prior candidates for investigation. No deletion is needed. Syntax and a plausible X timestamp alone cannot establish authorship or existence. Check list, All, refresh, alerts, detail and vote responses before release.

## Private player collection

Use a separate Node 24 worker with a durable private directory and approved X access. The web server does not start paid collection. [Recent search API](https://docs.x.com/x-api/posts/search-recent-posts). Use one assignment per approved EPL player and fixture. This first version covers single-appearance weeks, exact full-name search and one source. It will miss aliases. Hold ambiguous and double weeks.

1. Freeze the approved player ID, name, club code, matchweek, fixture ID, actual kickoff and freeze time before kickoff in the private editorial ledger. Record verified full time and appearance minutes separately after the match. Export the combined JSON with string fields playerId, name, clubCode, fixtureId, kickoff, frozenAt, fullTime and integer fields minutes and matchweek. Use ISO UTC timestamps. Verify the assignment against the frozen ledger before clearing. Never infer the final whistle from elapsed time.
2. Set X_BEARER_TOKEN in the private worker secret store. After budget approval, schedule the following hourly on one worker. Limit concurrency to one. Make each assignment available after the final whistle. Keep file permissions private. Each completed window is checkpointed. Failed searches can be retried during grace. Alert on nonzero exit, overdue assignments and fewer than two complete slots after full time plus 25 hours.

```sh
set -eu
umask 077
failed=0
for file in /private/fanpulse/*.assignment; do
  test -f "$file" || continue
  node scripts/collect-player-week.mjs collect "$file" || failed=1
done
exit "$failed"
```

3. The two half-open intervals run from kickoff to full time and from full time through the following 24 hours. Each attempt stops after ten pages of 100. Do not count partial, truncated or failed windows. Inspect the .slots file for page counts, timestamps, post URLs, IDs, authors and normalized fingerprints. No raw post text is saved. Keep these files outside the repository and web root. Observe platform retention and deletion requirements.
4. Review each original in context. Save a sibling file with the suffix .review appended to the assignment path. Supply playerId and fixtureId matching the assignment, reviewer, singleAppearance, cleared and a decisions object keyed by post ID. Values are numeric 1 for support, 0 for explicitly balanced and -1 for criticism, or the string "exclude" for abstention. Exclude deleted posts, news, ambiguous subjects, campaigns, cross-fixture duplicates and near copies. Check velocity spikes, identity, verified appearance and source completeness before setting both booleans true. Keep adjudication notes and a signed-off, immutable copy of the inputs privately.
5. Run `node scripts/collect-player-week.mjs assess /private/fanpulse/PLAYER.assignment` after full time plus 48 hours. At least two distinct retained posts are required. Cap at three per author and weight authors equally. Check search completeness before clearing. Keep diagnostic output private.
6. For the XI, add position (GK, DF, MF or FW) and quotes keyed by post ID in the private review. Each approved quote needs original and excerpt strings. The excerpt must occur verbatim in the original, be at most 240 characters and pass the post fingerprint check. Reopen the link to confirm the text, speaker, date and player before clearing. Retain only permitted excerpts. Do not publish private review files.
7. Use only the fanCandidate portion of the output for the reviewed player list in src/lib/published-fan-weeks.ts. Keep one edition per matchweek with an ISO publishedAt and a players array. For Reddit, review original comments against the same fixture window and appearance. Use direct comment permalinks, a consistent pseudonymous authorKey per player and platform, numeric stance and an approved excerpt. Exclude deleted and duplicate content. Reddit review is manual. Do not substitute thread summaries or treat a plausible URL as verification. Remove evidence on withdrawal.
8. Review both directions of the 4-3-3 selection. The weekly board uses only the reviewed posts, with no external performance requirement. Keep the weighted standings pipeline separate. An incomplete formation shows match discussions only. CTO review precedes publication.

## Hosting acceptance

The blueprint adds a database health probe. Background synchronization can still be running after the web service responds. The current free blueprint neither reserves an always-on instance nor declares a persistent disk. Before enabling paid hosting, obtain approval for the plan and storage. Back up the database, verify restoration on staging, attach durable storage at /data and confirm DATABASE_URL points to its SQLite file. On staging, save a test ballot, restart, and verify the same ballot and totals. Test the first visit after idle, inspect /api/health and confirm fixture sync completes. Roll back if data changes or the first request still fails. Never use production fan votes as test fixtures.
