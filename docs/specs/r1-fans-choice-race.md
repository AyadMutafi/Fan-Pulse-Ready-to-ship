# Fans' Choice — EPL pilot: R1 specification

Status: **PROPOSED — CTO sign-off required**. Owner: Astra. Decision owner: CEO.
Prepared 7 December 2026 for Friday 11 December. Base: `f2f4a30704d34e88252c3a0f2bb558dcb4abbb40`.
This document supersedes the November R1 preparation note for this work order. It is a design proposal, not a production schema or permission to publish scores.

## 1. Scope and gates

The concluded WC 2026 Ballon d'Or material is an archive, not the start of this race. No archival score, static array, legacy LeaguePlayer.sentiment, admin composite, buzz, in-app vote or FPL statistic enters the pilot. Start a new prospective season after approval; no invented backfill, ever. Public name remains **Fans' Choice — EPL pilot**, independent of France Football's award. Start and final freeze dates are unset until the CEO/CTO publish a calendar. If marketed as an annual award comparison, verify the next official announcement date before setting an earlier freeze; never reuse the concluded 2026 deadline.

| Gate | Observed status on 7 December | Consequence |
|---|---|---|
| Intelligence foundation, PR #3 | Merged at f2f4a30 | Pure TS prerequisites may be developed. |
| Production PostEmbedding/PulseSnapshot tables | CEO reports production db:push NOT run | No production queries or assumption that tables exist. No db:push in this work. |
| Audited metric, A2 / PR #5 | Open | No race UI, live points or adoption of legacy scores. Keep A2 branch untouched. |
| Item 13 durable storage | CEO deferred decision; ephemeral resets reported | No WeeklyPlayerScore persistence, migrations or publication. Decision alone is insufficient: demonstrate restore before activation. |
| R1 rules/calibration | Proposed, unvalidated | CTO sign-off and held-out calibration required before scoring activation. |
| R1-e UI | Not authorized this week | Contract below is specification only. PR #8 owns its existing home/award redesign; no duplicate implementation. |

The December work order authorizes the spec, scanner query correction and pure TS integrity module despite remaining gates. Branches: `docs/r1-race-spec`, `fix/epl-scanner-team-query`, `feat/race-integrity`. Workflow: author push → CTO review → CEO merge. No author merges.

## 2. Evidence contract and signal taxonomy

Adopt the player-week metric in [A2's A1 contract, §§3–4](https://github.com/AyadMutafi/Fan-Pulse-Ready-to-ship/blob/c98268cf706b474ba71b94632e65c0175eb86a5e/docs/metric-reconciliation-spec.md) as a pinned proposal reference, not a claim of approval. If A2's approved metric differs, reconcile and re-sign this version before adoption. No second runtime metric is implemented here.

Classify **(original post, player, attributable passage, fixture)**, not a whole thread or a player's name in isolation. Verify platform-native identity, author, event time, original text, player/fixture identity and appearance. Resolve canonical copies/reposts before near-copy checks. Count each post-target at most once.

| Signal | Example | Treatment |
|---|---|---|
| PERFORMANCE_OPINION | “His pressing was excellent today.” | Eligible only with verified player/fixture attribution and a successfully classified stance. |
| AWARD_CAMPAIGN | “Vote for him for the Ballon d'Or.” | Context only; never changes performance ratings, author means or points. |
| OFF_TOPIC | Transfer speculation without match assessment | Exclude from performance evidence. |
| NOISE | Spam, bare scoreline, unintelligible text | Exclude; never infer neutral sentiment. |

Split independently interpretable clauses in mixed performance/award posts. Only the performance passage supplies a stance. Ambiguous targets or inseparable clauses abstain. Failed classification is missing, not a successful NOISE or neutral decision. Record type, stance, exact supporting passage, decision version, evidence link and exclusion/review reasons. For the performance metric the stance is unfavorable −1, explicitly balanced 0 or favorable +1; unexpressed sentiment is null.

Retain observed C (distinct collected originals), D (independent deduplicated originals), and P (retained classified performance posts after caps), with `P <= D <= C`. Non-performance classifications never inflate P. Known successful empty collection may report 0 posts, but not a score of zero. Unknown counts remain null. Author identifiers are platform scoped unless a verified cross-platform identity mapping is recorded; missing authors are not distinct people.

## 3. R1-a: weekly scoring, precision and standings

Unit: contender × UTC ISO week, Monday 00:00 inclusive to next Monday exclusive. Assign by **verified fixture kickoff**, allowing that fixture's permitted reactions to cross the week boundary. From complete collection slots only, collapse copies, resolve integrity holds, then retain the first **three** eligible posts per `(platform author, player, week)`, ordered by event time and canonical source/post ID. Balance authors equally, not posts or engagement.

For each author a, let m(a) be the exact mean of retained signed stances. With U distinct authors:

`S = 50 × (1 + sum(m(a)) / U)` on 0–100.

Publish an assessed score only when **P >= 20, U >= 10, completedSlots / scheduledSlots >= 0.75**, identities/appearance are resolved, and all applicable integrity holds are adjudicated. All thresholds apply jointly. Do not round coverage before testing it: use `4 * completedSlots >= 3 * scheduledSlots`. If no eligible fixture or schedule is unknown, coverage is null, not 0 or 100%. No complete slots means no score. The scanner's bounded ten-post search cannot itself satisfy this contract or prove complete coverage.

Store S as an exact nonnegative numerator N / positive denominator D, with rational arithmetic. Display S to one decimal, half-up, **for presentation only**. Weekly points = half-up(S / 10, one decimal). Store integer `pointsTenths = floor((2*N + D)/(2*D))`; display `pointsTenths/10`. Never round the displayed score first. Examples: S=80 → 8.0 points; S=82.49 → 8.2; S=82.50 → 8.3. Measured all-unfavorable S=0 → 0.0 is valid only with qualifying evidence. Explicitly balanced qualifying evidence may yield 50. Neither is a missing-data default.

Season total = sum of **assessed frozen** integer pointsTenths. A missing week is a gap, not an awarded zero. No assessed week means null total and no rank. Show weeks assessed / elapsed closed race weeks alongside any total; the denominator is the common season calendar, with pre-entry/no-fixture weeks explained in detail.

Order standings by:

1. Assessed total points descending.
2. Exact S in the **same latest closed race week** for everyone, descending; missing after observed. Do not find a different latest available week per player.
3. Aggregate coverage `sum(completedSlots)/sum(scheduledSlots)` over eligible frozen weeks to the release cutoff, descending; unknown denominator sorts last. Include failed known scheduled slots; never drop outages or only use assessed weeks.
4. Equal tuples share competition rank (1, 1, 3). Stable player ID controls display order only, not rank. Compare exact rational quantities by cross multiplication.

No score/point calculation runs from live posts when a standings page is read. Latest-week ties, coverage and totals must use the same selected immutable release rows. Live edits, removed posts or changing API responses cannot silently alter a historical release.

### Calibration before adoption

Use at least eight consecutive completed weeks of verifiable contemporary evidence, including busy and thin weeks. Freeze dates, roster, source schedule and candidate thresholds before examining outcomes. Use at least the first four weeks for tuning and the last four untouched for temporal validation; if old evidence is unavailable, collect prospective shadow weeks. Shadow data is never retroactively awarded as public points.

Two independent reviewers label at least 30 stratified post-targets/week (performance, campaign, neutral, mixed targets and failures), resolve disagreements and blind reference raters to model output. Report performance precision/recall, campaign leakage, author-balanced score MAE, assessed fraction by club/position/language/competition and rank sensitivity to source removal and threshold changes. Quantify rounding-induced ties versus exact unrounded points. Proposed adoption targets: performance precision >=0.90, MAE <=10/100 on evaluable held-out player-weeks, zero award-only contributions in adjudicated test cases and deterministic replay. Report sample sizes, missingness and uncertainty; none of these targets is claimed achieved.

Calibrate cosine threshold (initial 0.95), author cap (initial 3), hourly spike history (initial minimum 12 complete hours), delta z (initial 2) and absolute excess (initial 10 independent posts/hour). Compare Holt to naive carry-forward on identical observed windows. Report false-alert rate and detection by history length; CTO must pre-register acceptable false-alert limits before promotion. Common football phrases and genuine match-event surges need adjudication. If validation is sparse or fails, the rule remains experimental and no race points ship.

## 4. R1-b: schema proposal only

**No Prisma schema edits, SQL, migrations, db:push, persistence adapter or cron writes are included.** Proposed storage types and invariants:

| Record | Proposed fields / keys | Required invariants |
|---|---|---|
| RaceSeason | id; label; scope; status PROPOSED/ACTIVE/FROZEN; startsAt; freezesAt; timezone UTC; immutable week calendar, whitelist, fixture/source roster and ruleset version/hash | startsAt < freezesAt; publish the approved calendar before entry. Freeze rules for the season; material changes require a new version and prospective effective date. |
| RaceContender | id; seasonId; stable playerId; verified clubId; entryWeek; optional exitWeek; eligibility source/date; editorial inclusion reason; whitelist version | Unique season/player; effective dates on week boundaries. New names start next open week. Transfer out ends future eligibility without erasing earned rows. Club identity history retained. |
| WeeklyPlayerScore | id; seasonId; contenderId; weekStart; edition; status ASSESSED/AWAITING/UNDER_REVIEW/NO_FIXTURE/PRE_ENTRY; exact score numerator/denominator; pointsTenths; postsAnalyzed P; collected C; deduplicated D; uniqueAuthors U; completedSlots; scheduledSlots; coverageRatio; frozenAt; reasonCodes; integrityDecisionId; inputManifestHash; metric/classifier/embedding/ruleset versions; optional supersedesId | Unique season/contender/week/edition. All rows immutable once written, including insufficient-evidence rows. Assessed rows require score and points; unassessed rows require both null. Integer count constraints; unknown counts null. coverageRatio derives from stored integers and is null for absent/unknown denominator. Store exact integers as lossless integer/decimal text, not JS floating totals. |

Foreign-key contender/season consistency is mandatory. Week must belong to the season calendar. An original edition is unique; each supersession references the immediately prior edition for that same player-week. Store correction author, reason and review approval. Never UPDATE or DELETE a frozen row; a new edition does not erase the earlier record.

**Release manifest (required supporting durable artifact):** immutable release ID, season/week cutoff, exactly one selected row ID per eligible contender/week, prior release ID, rule/calendar versions, frozen time and content hash. Also retain a permissible audit manifest with canonical source IDs, event/retrieval times, slot outcomes/watermarks, classifications, author keys, dedup/cap exclusions and review dispositions. The hash alone is not enough to restore the ledger.

Future freeze transaction stages every expected contender (including AWAITING), validates identities/counts, writes immutable rows and atomically commits the release marker. Same input keys + digest on retry is a no-op; conflicting digest requires a correction review. Do not expose partial weeks. Corrections append an edition and an approved new manifest selecting it; standings identify the release ID and correction notice.

**Reconstruction:** read the selected frozen rows and manifest only. Sum integer points, apply the frozen tie tuple, reproduce release hash with social APIs offline. Restore ledger plus manifests from durable backup and test a crash mid-freeze, duplicate job and correction replay. An ephemeral reset with missing frozen records yields “Awaiting restored race records”; never regenerate from today's post stream or fill missing weeks with zero. Raw source retention follows provider requirements; retain permitted derived audit evidence and identity hashes. Item 13 must specify backup location, retention, restore owner and demonstrated recovery, not merely a paid instance.

## 5. R1-c: named monitoring whitelist

Proposed **26 players**, not nominees or a quality ranking. Club membership is checked against the [Premier League's published 2026/27 squad-number list](https://www.premierleague.com/en/news/4725682), accessed 7 December. These are monitoring rationales with zero scoring weight. Recheck official registration, stable player IDs and current club at activation; keep the evidence date. No claim that current collection coverage is sufficient.

| Player | Club | Why include in the measurement pilot |
|---|---|---|
| Erling Haaland | Manchester City | Test finishing praise versus bare goal announcements. |
| Declan Rice | Arsenal | Test opinions about midfield control and defensive work. |
| Gabriel Magalhães | Arsenal | Include centre-back reactions and aerial-play assessment. |
| Bruno Fernandes | Manchester United | Test creative-risk opinions across contrasting results. |
| William Saliba | Arsenal | Enable within-club comparison of defender coverage. |
| Bukayo Saka | Arsenal | Test attribution of wing-play and chance-creation opinions. |
| David Raya | Arsenal | Include goalkeeper distribution and box-command opinions. |
| Martin Ødegaard | Arsenal | Test assessments of creative influence beyond goals. |
| Viktor Gyökeres | Arsenal | Compare forward coverage across club and international fixtures. |
| Virgil van Dijk | Liverpool | Test defensive leadership opinions without achievement proxies. |
| Alisson Becker | Liverpool | Provide a second goalkeeper coverage cohort. |
| Florian Wirtz | Liverpool | Test target resolution in attacking-combination discussion. |
| Alexander Isak | Liverpool | Test movement and link-up opinions separately from finishing. |
| Alexis Mac Allister | Liverpool | Include opinions on build-up contributions. |
| Dominik Szoboszlai | Liverpool | Test pressing and transition-related passages. |
| Gianluigi Donnarumma | Manchester City | Add another goalkeeper and international collection context. |
| Rúben Dias | Manchester City | Compare defender coverage across clubs. |
| Phil Foden | Manchester City | Test performance attribution across attacking roles. |
| Rayan Cherki | Manchester City | Test dribbling and final-pass opinion classification. |
| Antoine Semenyo | Manchester City | Broaden wing-play and international source coverage. |
| Cole Palmer | Chelsea | Establish a control for the formerly Chelsea-biased scanner. |
| Moisés Caicedo | Chelsea | Include ball-winning opinions beyond goal-led coverage. |
| Estêvão | Chelsea | Test treatment of emerging-player advocacy versus performance. |
| Bryan Mbeumo | Manchester United | Compare wide-forward coverage across club contexts. |
| Matheus Cunha | Manchester United | Test carrying/creation passages in multi-player posts. |
| Morgan Gibbs-White | Nottingham Forest | Include a creator outside the five heavily represented clubs. |

This shortlist is intentionally bounded and club-skewed; do not describe it as all-EPL or worldwide representation. `findEPLClub` currently omits some clubs, including Nottingham Forest. The narrow query fix rejects unresolved codes; roster/dictionary completion is an activation prerequisite, not permission to silently search Chelsea or use a three-letter code. Every whitelist name needs a verified query/club binding before collection.

### Collection windows and coverage

For whitelisted names only: EPL, UCL and senior international fixtures during declared international breaks. No expansion to all teammates/opponents; cup/other competitions remain excluded unless prospectively approved. Resolve appearance before attributing an eligible performance.

Before kickoff freeze the fixture and approved source roster, with two slots per source: `[kickoff, fullTime)` and `[fullTime, fullTime+24h)`. The verified final whistle closes the first slot; abandonment/unknown end produces an incomplete window pending adjudication. Allow 24h ingestion grace after the last reaction window closes, then freeze the player-week. Final season cutoff admits only fully closed windows/grace. Postponements belong to their actual kickoff week. Cross-week posts still belong to their fixture's kickoff week. Ambiguous fixture attribution abstains; never count twice.

A completed slot requires successful pagination to its declared boundary and a recorded decision or abstention for each item. Failed/truncated/quota-limited or unfinished slots remain in the denominator and supply no rating inputs. A bounded model search is partial evidence, not proof of complete pagination. Freeze schedule before collection; never shrink it after failure. R = completed / scheduled slots; P and U use retained classified inputs from completed slots only. A verified no-appearance/no-fixture week is a non-opinion state, not an adverse score.

**Parity:** retain the pilot label until at least eight comparable shadow weeks establish EPL versus UCL/international coverage by source, supported language, position and club. Report assessed/eligible player-weeks, slot completion, author counts, classification error, sample sizes and uncertainty. Candidate thresholds for CTO agreement: absolute assessed-rate gap <=10 percentage points and >=75% completed-slot coverage in each cohort. Sparse strata cannot pass by being omitted. If denominators are too small, keep collecting and keep the label. This pilot cannot establish worldwide parity from EPL players alone.

## 6. R1-d integration contract

`src/lib/race-integrity.ts` on `feat/race-integrity` accepts caller-supplied records; it never imports Prisma, queries prod, embeds text, writes scores or invokes a scheduler. A missing PostEmbedding/PulseSnapshot source means unavailable evidence. Model installation and full ingestion adapters are future gated work.

The caller must verify and canonicalize originals, classify passages and pass the complete player-week (not independent pages). PostEmbedding inputs carry source/postId, pinned model and JSON vector with expected dimensions. Missing/mixed/invalid vectors cannot silently bypass suppression. Deterministically retain the earliest representative; cosine >=0.95 identifies a candidate copy, excludes it from the candidate sample and requires human review. Compare to representatives rather than transitive chains. A false-positive cluster is adjudicated in the audit manifest before any future freeze; this utility does not approve overrides. Apply per-author caps after suppression. Record exclusions, similarity and representative IDs. FILTERED means only that filtering ran, never that P/U/R gates or points are approved.

**Velocity semantics:** PulseSnapshot's existing postCount does not record interval or coverage. It must not be interpreted directly as independent hourly volume. A future adapter needs verified non-overlapping one-hour windowStart/windowEnd, complete-coverage flag, identical player scope, source-roster version and count definition. Use independent performance-post counts, not sentiment values, cumulative counters or weekly-cap-censored totals. Unknown hours stay missing; do not use the forecast builder's carry-forward fill as evidence of observed traffic.

Fit `holtForecast` on prior contiguous covered hours only (minimum 12); exclude the candidate hour. Run `detectDeltaAnomalies` on **negated counts** because its implementation detects negative shocks, then inspect only the newest delta. Flag when excess >=10 posts/hour and either excess exceeds `z * residualSigma` (initial z=2, sigma=band/1.2816) or the newest upward delta meets z. Missing/short, gapped, incompatible or zero-residual-variance history returns BASELINE_UNAVAILABLE; never “no manipulation.” Genuine zero in an observed complete hour is valid. Both a spike and missing baseline prevent autonomous clearance: a reviewer must adjudicate using provenance before any future points freeze. A NO_SPIKE result is not a bot-detection guarantee. Backtesting/calibration are still required.

## 7. Empty states and acceptance

- Insufficient/unknown evidence: **“Awaiting enough fan reactions”**, with null score/points; measured counts may appear separately.
- Pending integrity adjudication: “Under review”, null points. Missing baseline is disclosed as “Awaiting baseline evidence” in internal detail, not a neutral verdict.
- No eligible fixture: “No eligible fixture this week”; no opinion or awarded zero.
- Lost frozen records: “Awaiting restored race records”; no live-stream reconstruction.
- An old valid release may be shown only with its actual frozen timestamp and stale status; never use request time or most recent Friday as an evidence date.

Acceptance fixtures for eventual adoption: 20 posts, 10 authors, 3/4 slots and eight favorable/two unfavorable equally weighted authors yields S=80 and 8.0 points; independently reducing P to19, U to9 or slots to2/4 yields null. All campaign-only posts yield no performance observation. Add a fourth author post, change match stats/votes or repeat collection: approved evidence membership and score remain deterministic. Mixed praise/award text cannot leak advocacy. No actual data or scores are generated by these examples.

Freeze/replay tests must cover atomic publication, concurrent retries, immutable supersession, ties including missing latest week, partial outage, and restoration with APIs offline. The pure TS PR tests empty/single input, duplicate-heavy samples, caps, missing/malformed vectors, classification exclusions, velocity spikes and unavailable baselines. Those unit tests do not certify production collection or historical calibration.

## 8. Review hand-off

CTO signs: A2 metric version, schema invariants, thresholds, whitelist/activation identity checks, collection windows, coverage/parity criteria, calibration protocol and pure TS interfaces. CEO selects durable storage and authorizes season dates/merge only after gates clear. Friday status is **NO-GO for race launch; prerequisite work only**. Track current evidence in `docs/friday-go-no-go-2026-12-11.md`.

References: [R1 directive](https://github.com/AyadMutafi/Fan-Pulse-Ready-to-ship/issues/2#issuecomment-7235605057), [PR #3](https://github.com/AyadMutafi/Fan-Pulse-Ready-to-ship/pull/3), [A2 / #5](https://github.com/AyadMutafi/Fan-Pulse-Ready-to-ship/pull/5), [PR #8](https://github.com/AyadMutafi/Fan-Pulse-Ready-to-ship/pull/8), [PR #9](https://github.com/AyadMutafi/Fan-Pulse-Ready-to-ship/pull/9). The December 7 CEO work order controls this week's restricted scope.
