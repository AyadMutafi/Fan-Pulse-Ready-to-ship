# MW1–15 evidence replay · 27 December 2026

Follow-up to #68. This is a partial archive. No weekly award or season points qualify yet.

| MW | Verified X posts | Distinct players |
|---|---:|---:|
| 2 | 2 | 1 |
| 4 | 1 | 1 |
| 7 | 5 | 1 |
| 9 | 5 | 1 |
| 11 | 1 | 1 |
| 13 | 1 | 1 |
| 14 | 9 | 3 |

The remaining eight weeks have no admitted posts. The initial inventory contained 78 X links. Public embeds returned for 77, one returned HTTP 403. The reviewed excerpt whitelist retains 24. Ambiguous replies without clear player attribution were excluded. Labels come from the existing reviewed watchlist. Sampling favours popular players and celebratory threads. These counts measure recovered evidence only.

All 54 Reddit references remain unverified. No approved no-cost credentials were available. Even the full list would cover at most four players in a week. The optional wider search is therefore important. Never substitute the research fragments for complete post metadata.

## Reproduction

Run from the repository root with Node 24. No paid providers are used.

- Run `node scripts/recover-history.mjs` for a fresh read-only verification. The public X embed check only revisits the reviewed whitelist. Add a reviewed short excerpt keyed by status ID for any newly reviewed watchlist input.
- Add `--reddit` only with approved Reddit OAuth configuration and REDDIT_NO_COST=1. This checks the inventory through the existing collector, then searches match threads for both teams in each fixture, using actual FPL minutes. The existing collector can return partial results if a thread is inaccessible. No paid X searches.
- Add `--stage` to regenerate the two JSON inputs locally for review. Missing timing or loss of an admitted URL stops replacement. Inspect changes before merging. No production writes, environment changes, recurring background jobs or edits to immutable locks.
- Run `node --test tests/historical-reddit.test.mjs tests/history-replay.test.mjs tests/season-ranking.test.mjs`.

The staged run replayed responses fetched from the sources below. FP_REPLAY points to a private cache with f (fixtures), b (bootstrap), l{week}, d{YYYYMMDD}, s{ESPN event ID} and x{status ID}. Raw provider responses are excluded from Git. Never stage untrusted caches.

## Provenance and checks

[Official fixtures](https://fantasy.premierleague.com/api/fixtures/) and [rosters](https://fantasy.premierleague.com/api/bootstrap-static/) supply match identity and team codes. [FPL live data example](https://fantasy.premierleague.com/api/event/2/live/) supplies fixture minutes and BPS inputs. The BPS percentile is FanPulse's own transformation.

[ESPN scoreboard example](https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard?dates=20260821) resolves the event ID. For each entry in history-audit.json substitute its ESPN ID into [this summary URL](https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/summary?event=401879301). Match competition, kickoff UTC, both sides and score. Require one explicit second-period end-of-regular-time UTC event. For [Brighton v Brentford](https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/summary?event=401879244) the general clock flag was false. The same provider recorded the same play ID and timestamp in both commentary and key events. This is an internal consistency check, not independent corroboration. An event timestamp can differ from the physical whistle. No minute-based approximations.

The existing timing gate requires ten fixtures and twenty clubs. Kickoff is inclusive and the last FT plus 24 hours is exclusive. X timestamps are decoded from IDs and matched to reviewed dates. A [public embed](https://publish.x.com/oembed?url=https%3A%2F%2Fx.com%2Fxrongest%2Fstatus%2F2094520613117313535&omit_script=true) must agree with the original link, account and verbatim excerpt. The URL alone cannot qualify.

Locks and existing live editions take priority. Replay uses the shared pool, ranking and formation code. Below five eligible players only sources appear. At five, the Top 5 and season points can be computed. Each XI requires a full 4-3-3 and the second XI excludes the first. No historical on-platform ballots were inferred. Replayed inputs are reviewed archive data, never a retroactive Day+1 lock.

## Full-roster discovery · 28 December 2026

Run with Node 24 from the repository root. A daily account automation starts on 29 December (Asia/Aden) and rotates one week per day. It is separate from Render and GitHub Actions. It reports privately and cannot publish or lock rankings. If a source rejects a request, report the failure and retry after cooldown. Never replace a successful archive with a failed run.

```sh
FP_REPORT=/tmp/fp-mw1.json node scripts/history-discovery.mjs 1
# Omit the number for all 15 weeks. Save aggregate counts only in Git.
node scripts/history-discovery.mjs --summary
node scripts/recover-history.mjs
```

The dictionary covers FPL's registered pool. Search only positive-minute appearances using the historical fixture side where available. Reject missing or inconsistent lineups. Per week, reuse one PremierLeague page, ten fixture tags and twenty club tags on the [public hashtag endpoint](https://docs.joinmastodon.org/methods/timelines/#tag). Each page samples up to 40 items. The paging cursor targets the audited cutoff for league and match tags and kickoff plus 210 minutes for club tags. It is a retrieval hint. Check timestamps separately. This is a bounded sample of indexed public posts, with no guarantee of exhaustive coverage. A successful query can be empty. Mentions count unique normalized text within a fixture matching one player. Links count distinct original status IDs. Anchors identify known press, club or statistics accounts. Neither count represents verified reactions.

Only linked originals can advance. Native Mastodon posts and classifier suggestions never score. Keep FP_REPORT private. Approved Reddit OAuth also requires REDDIT_NO_COST=1 for discovery. Do not supply paid keys. For an independently reviewed supporter post on X, add week, numeric fixture, playerId (fpl-ID), url, role (supporter), label, date and a short exact player-specific excerpt to reviewed-history-x.json. Confirm the account, player, match and stance before adding. Recovery rechecks the original embed and timing. Use --stage on recover-history.mjs only after verification, inspect the diff and submit for review. No direct writes to production.
