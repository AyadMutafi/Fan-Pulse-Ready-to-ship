# MW18 release checks, 31 December 2026

## Full-time evidence

The [FPL fixture feed](https://fantasy.premierleague.com/api/fixtures/) supplied ten MW18 scores with finished_provisional true and finished false. For each match the existing whistle validator checked the same competition, home and away clubs, score, kickoff, full-time flag, unique second-half end and UTC wall clock in the ESPN summary. A provisional score by itself cannot establish a timestamp. The clock records are scoped to these ten fixtures. Reject a changed fixture set instead of applying another season's finish times.

|FPL fixture|Score|Final whistle UTC|ESPN summary|
|---|---|---|---|
|176|0–5|2026-12-29T21:25:20Z|[401879190](https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/summary?event=401879190)|
|180|1–1|2026-12-29T21:19:50Z|[401879186](https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/summary?event=401879186)|
|174|0–0|2026-12-29T22:07:59Z|[401879192](https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/summary?event=401879192)|
|172|1–3|2026-12-30T21:25:26Z|[401878730](https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/summary?event=401878730)|
|173|0–2|2026-12-30T21:29:42Z|[401879193](https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/summary?event=401879193)|
|175|1–2|2026-12-30T21:21:39Z|[401879191](https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/summary?event=401879191)|
|178|2–0|2026-12-30T21:25:19Z|[401879188](https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/summary?event=401879188)|
|179|2–2|2026-12-30T21:26:47Z|[401879187](https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/summary?event=401879187)|
|171|2–5|2026-12-30T22:17:45Z|[401879194](https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/summary?event=401879194)|
|177|0–4|2026-12-30T22:06:25Z|[401879189](https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/summary?event=401879189)|

The final whistle was 30 December at 22:17:45 UTC. The evidence window ends 31 December at 22:17:45 UTC. The [updated dry run](mw18-preview.json) returns no qualifying edition. It supersedes the earlier incomplete fixture state. No approved Reddit credentials were used. The 109 X originals included 108 anchor accounts and one embed with no eligible opinion. Nine private Bluesky leads carry no ranking credit. The board is five players short. The existing automatic display path depends on FANPULSE_AUTO_MW18=1 and approved zero-cost Reddit access. It runs on board requests and cannot overwrite a locked week. No environment flags were changed.

## Season recovery

The default Hermes job uses atomic private checkpoints and a 55-second historical target plus any in-flight read. Adds two club tags on existing origins to the fixture tag, preserving completed page keys. The MW14 continuation started at 30 successful keys and ended at 36. Six discovery links and 65 linked originals, all 65 anchors. No qualifying additions. Existing coverage remains three players, target eight. Do not mark the 14-day criterion complete. After merge, update the Hermes checkout. The PC must remain awake for subsequent ticks.

## Local validation

- Ran node scripts/preview-week.mjs 18 against the saved discovery file with live HTTP reads, no publishing.
- Ran node scripts/backfill.mjs 14 against a private checkpoint copy, followed by node scripts/free-evidence.mjs 14 in its backfill directory.
- Chromium at 360px and 1280px in both themes, using the branch components and an isolated SQLite database. Captured FPL inputs and stubbed unrelated dependencies. Checked ten result meters, sixteen report meters, archive collapse, reload after voting, browser errors and page width. No live ballots were cast.
- The three fair-poll choices preserve the old yes, mixed and no mapping. The heat gauge maps to positive, mixed and negative votes. Counts now appear below 20 only for contextual polls. This is a deliberate visibility change. No individual identities are returned. Clearing both browser storage and cookies resets device identity.

