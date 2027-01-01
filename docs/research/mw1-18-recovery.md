# EPL evidence recovery, 31 December 2026

## What counts

This audit separates stored, reviewed evidence from private discovery. The same link can occur in several inventories. Do not add their counts together. A status identified by an X URL, a timestamp derived from its ID or a player name alone establishes no fan opinion. Original authorship and exact URL checks precede attribution. An attribution match still requires independent review. No process here writes to rankings or changes a locked week.

## Priority cases

**MW18.** The [ten verified fixtures](../../src/lib/mw18-whistles.json) give a final whistle of 30 December at 22:17:45 UTC and an exclusive Day+1 cutoff of 31 December at 22:17:45 UTC. This run took place after full time while the collection window was open. The initial 109 X links included 108 known discussion sources. The one other original passed URL and author checks. Its player mention described a goal without a qualifying direct opinion. No new eligible player resulted.

A separate origin replay at 18:10 UTC covered the 446 Mastodon and Bluesky items in the initial 487-item discovery checkpoint. The remaining 41 were outside that two-platform replay.

| Origin result | Mastodon | Bluesky |
|---|---:|---:|
| Positive review lead | 0 | 9 |
| Matched, needs review | 3 | 334 |
| Restricted or mismatched | 0 | 91 |
| Identity changed | 5 | 0 |
| Quoted | 0 | 1 |
| Unavailable | 0 | 3 |

The nine leads concerned nine players. Neither platform is eligible under [postIdentity](../../src/lib/fan-xi.ts). The live board remained five players short. No paid X endpoint or Reddit access was used.

**MW14.** The original sample of 67 X links split into 66 discussion sources and one successfully resolved original. That original discussed Crystal Palace's defending and did not identify a participating player by an accepted alias. There were no broken embeds in that sample. Discussion starters are useful for locating replies, but the original and its replies have separate identities. Public embeds do not enumerate the replies. The archive still has nine reviewed posts for three players, five players below the recovery target of eight.

**Older watchlist.** The [pilot inventory](../../src/lib/epl-watchlist-mw14.json) contained 78 X links. The existing archive accounts for 24. A separate recheck of the remaining 54 found 47 without an exact first or last name token, six name-token matches and one HTTP 403. Name-token matching was used solely for triage. The six included account tags, general comments, milestone discussion and ambiguous references. They supplied no new approved excerpt. No retry around the restriction. These 54 X links are separate from the [54 Reddit references](mw1-15-reddit.md), which still require approved no-cost access.

## Expanded recovery sample

Each row uses the latest checkpoint from this run. Counts include the initial sample. The columns track linked X records per week, not distinct fans. The third column combines known discussion starters and watched accounts. A manual candidate would still need review. MW16 was checked from the published edition only.

| MW | Linked X records | Discussion or watched | No participant alias | Multiple players | Other attribution failure | Failed or mismatched read | For review |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 8 | 7 | 1 | 0 | 0 | 0 | 0 |
| 2 | 110 | 108 | 2 | 0 | 0 | 0 | 0 |
| 3 | 31 | 31 | 0 | 0 | 0 | 0 | 0 |
| 4 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| 5 | 22 | 21 | 0 | 0 | 1 | 0 | 0 |
| 6 | 4 | 4 | 0 | 0 | 0 | 0 | 0 |
| 7 | 63 | 63 | 0 | 0 | 0 | 0 | 0 |
| 8 | 2 | 2 | 0 | 0 | 0 | 0 | 0 |
| 9 | 51 | 50 | 1 | 0 | 0 | 0 | 0 |
| 10 | 4 | 4 | 0 | 0 | 0 | 0 | 0 |
| 11 | 9 | 9 | 0 | 0 | 0 | 0 | 0 |
| 12 | 42 | 40 | 1 | 1 | 0 | 0 | 0 |
| 13 | 36 | 36 | 0 | 0 | 0 | 0 | 0 |
| 14 | 114 | 111 | 3 | 0 | 0 | 0 | 0 |
| 15 | 14 | 14 | 0 | 0 | 0 | 0 | 0 |
| 16 | Stored only | — | — | — | — | — | — |
| 17 | 87 | 82 | 3 | 1 | 1 | 0 | 0 |
| 18 | 119 | 117 | 1 | 0 | 1 | 0 | 0 |

The expanded scan checked 717 linked records across 17 weekly samples. MW16 retained 23 players with 68 distinct stored links. The existing MW1–15 replay still contains 24 links across seven partial weeks. No new entries were added to any board.

The main constraint was source type. Of 717 X records, 693 were known discussion sources and another seven came from watched accounts. Of the remaining 17, twelve failed to identify a participant, two matched multiple players and three failed other attribution checks. These figures describe the fetched sample only.

MW14 advanced from 42 completed page keys to 89 of 150. The other 61 keys had failed reads pending retry or review. Additional fixture and club hashtag passes used the existing pageJobs, chunk and ingest helpers on Mastodon and Bluesky. MW18 returned 20 successful page reads out of 42 attempted in those supplemental passes. The failure counts describe discovery requests, separate from the original-post checks in the table. The two priority samples grew from 67 to 114 and from 109 to 119 respectively. No threshold changed.

## Reproduce on the private worker

Use Node 24 with the existing private Hermes checkpoint directory. Do not upload it. The report reads MW1–15 from the backfill subdirectory, MW17–18 from the live folder and MW16 from the published edition. MW16 is a local validation of stored records, without a fresh Reddit request.

```powershell
Set-Location "$HOME\FanPulse-Hermes"
node scripts/recovery-report.mjs 18 14
node scripts/recovery-report.mjs
node scripts/free-monitor.mjs --offline
Start-Process "$HOME\.fanpulse-review\summary.html"
```

The first command with week numbers is a targeted alternative to the full pass. Each run emits aggregates only. Missing checkpoints, blocked reads and changes to the cutoff are reported separately. HTTP 403 or 429 stops the batch. Other original read failures appear in the reason counts. A manual review count is not a publishable vote count. A week with no eligible additions can still have reviewed evidence from earlier work.

The existing no-agent schedule advances the MW1–15 queue. Use the existing private folder and one writer at a time. For a standalone historical tick set `$env:FP_PRIVATE_DIR = "$HOME\.fanpulse-review"` and run `node scripts/backfill.mjs 14` while the scheduled worker is idle. Completed page keys survive upgrades. Failed pages are retried after untried pages, up to three total attempts. Known discussion sources are removed before allocating the four-link review batches. The Hermes panel counts saved batches and outstanding page failures. The standalone report never changes batch progress.

Results depend on local checkpoint contents, public endpoint availability and the observation time. The report cannot establish that a missing opinion never existed. Keep partial weeks intact until a qualifying source is verified.
