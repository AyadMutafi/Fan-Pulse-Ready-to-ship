# A2 metric integrity

Implementation against `d4f7a7a952c94a8f295f93330772ef6c1267be8e`, reviewed locally on 3 December 2026. The contract is [A1](metric-reconciliation-spec.md), including [CTO conditions C1/C2](https://github.com/AyadMutafi/Fan-Pulse-Ready-to-ship/pull/4#issuecomment-7290195851).

## Fix map

| Request | Implementation |
| --- | --- |
| 1. Seed exclusion | Removed `src/lib/transfer-pulse/seed.ts` and `scripts/seed-realistic-transfers.ts`, and their startup path in `src/instrumentation.ts`. `src/lib/transfer-pulse/snapshot.ts` ignores legacy aggregates, posts and source assertions. Public lists require currently verified original reports. Existing database rows remain intact. |
| 2. Ingestion failures | `src/lib/transfer-pulse/ingest.ts` requires original identity, event time and a target-specific classification with an exact passage. Failed or missing decisions supply no K records. Truncation, quota and classification failure cannot advance the complete watermark. |
| 3. AI nulls | `src/lib/ai/sentiment.ts`, `src/lib/latest-transfer-tweets.ts` and `src/lib/ai/README.md` define and propagate null analyses. Missing/duplicate/invalid decisions never become neutral. |
| 4. EPL empty/failure | `src/lib/epl-sentiment-scanner.ts` and `src/app/api/epl/compute-pulse/route.ts` return null and Awaiting when assessed player-week evidence is absent. |
| 5. Composite withdrawal | `src/lib/league-pulse-engine.ts` implements the provisional A1 arithmetic for adjudicated replay inputs. Public legacy EPL, World Cup, award and Fantasy sentiment composites are withheld. There is no public fallback to FPL form or match results. |
| 6. Original reports | `src/lib/transfer-pulse/original.ts` reads the platform original, matches identity, author and date, and validates the exact saga claim. `TransferReportCheck` records successful and unsuccessful checks. An expired or failed check removes current attribution. Placeholder candidates never qualify. |
| 7. Stories | `src/lib/story-generator.ts` and `src/components/Stories/StoryViewer.tsx` remove citation-ranking and reliability claims, synthetic mood changes and score rankings. Roster highlights are explicitly roster highlights. `src/lib/story-live-sources.ts` withholds unsupported legacy signals. |
| 8. Empty states | `src/lib/transfer-pulse/metrics.ts` supplies integer C/D/K/category counts, explicit neutral, largest-remainder percentages and null opinions at K=0. Equal excited/dreading counts have no directional caption. `TransferPulseCard.tsx`, `TransferCollectible.tsx`, `TransferSagaDetail.tsx` and `ShareableTransferCard.tsx` consume the same projection. |
| 9. Freshness and votes | `src/lib/transfer-pulse/auto-refresh.ts` uses 30 minutes per saga. Immutable sweeps retain the previous complete sample through partial/quota failures. The vote route performs upsert and aggregate read in one transaction. Clients update only after acknowledgement. Failed reads produce null, and failed writes preserve the last acknowledged state. |
| 10. Alerts | `src/app/api/transfers/alerts/route.ts` uses fresh, report-backed, measured post activity. Legacy buzz and likelihood are not read. |
| 11. Home and cards | `src/app/page.tsx`, `src/components/tabs/TransfersTab.tsx` and the shared card components remove buzz gates, inferred neutral, request-time freshness and empty-ballot direction. Alternate transfer-tab entry points reuse the same implementation. |
| 12. C1 and C2 | `docs/metric-reconciliation-spec.md` explicitly states conditional provisional pilot ratings, calibration before race adoption, and the cap per `(author, player, week)`. |

`TransferMetricSnapshot` stores the immutable public projection and private replay references, including hashed ballot keys. A detail request with `?snapshot=<snapshotId>` returns that dated projection. The share image and native text use exactly the snapshot shown by the card. Private author keys, original text and ballot keys are not returned through the public snapshot API.

## Broader invariant audit

Additional unsupported paths were found outside the twelve named files. The social-sentiment and fan-talk endpoints, retrospective/static sentiment selections, award composites, goal-event proxies, invented match-momentum curves/volumes and Fantasy sentiment recommendations now return unavailable states. Their legacy writers are disabled or removed. Actual FPL statistics, fixtures and in-app ballot submission remain separate features. The public ratings endpoint no longer selects players using legacy pulse ranks or turns an empty rating into zero.

Removed unused retrospective/buzz engines and static score arrays so they cannot be reused as A1 measurements. Nullable schema fields replace default 50/0.5 opinions. Legacy rows are retained for audit. Restoring withheld features requires the missing evidence pipeline, rather than re-enabling a fallback. This is a material change to existing public surfaces and needs CTO UI review.

## Verification and limits

- `npm run test:a2` checks all eleven A1 §7 synthetic fixtures, SQLite route transactions and failure handling, schema upgrade preservation, original-identity validation and unavailable public aggregates. It also replays the six committed Barcola outputs byte-for-byte.
- `tests/a2/contract.test.ts` evaluates already adjudicated performance inputs for the provisional rating/XI/race arithmetic. It does **not** certify a live performance classifier, fixture-window collector, immutable race database or eight-week calibration. No such scores or standings are publicly published.
- `tests/a2/routes.test.ts` exercises replacement votes, a deliberately failed write, a failed vote read, report expiry, complete/partial/quota sweeps and historical snapshot retrieval with real SQLite storage and mocked source responses.
- `tests/a2/migration.test.ts` starts with the supplied main schema, applies `prisma/a2-metric-integrity.sql`, verifies legacy row preservation and checks foreign-key integrity. It performs no production migration.
- The production build passes with the repository's existing `ignoreBuildErrors` setting. A separate full TypeScript check remains failing on pre-existing repository diagnostics. The comparison against the supplied main revision found no newly introduced diagnostics. A build is not claimed as a clean TypeScript check.
- [Barcola evidence](evidence/a2-barcola/README.md) is an offline route/component replay of the dated public capture. It is not a claim that A2 has been deployed or that a live source sweep succeeded. The share SVG was rasterized and visually inspected locally.

## Source coverage

Complete social collection requires paginated native X API results (`X_BEARER_TOKEN`). The bounded existing Grok/Z.ai searches remain candidate discovery only and report partial coverage. They cannot certify that a seven-day result set is complete, including when they return no candidates. No subscription was bought or source access assumed.

Recent-search runs stitch a previously completed overlapping segment to cover the opening edge of the exact seven-day window. Initial bootstrap, insufficient pagination and failed classification remain partial. The manifest records the segment boundaries, outcomes, source/provider, target and classifier version. This path is covered by synthetic provider responses, not a successful live paid-API run.

## Decisions and release gates

1. **CEO — seed disposition.** Purge versus tag remains undecided. Exclusion is implemented; existing rows are not purged or tagged by this branch.
2. **CEO — pilot visibility.** Choose sentiment-only pilot or explicitly provisional ratings. Public assessed player-week ratings remain withheld pending authorization and evidence.
3. **CTO — race adoption/storage.** The existing PR #3/storage prerequisites and eight-week calibration remain outstanding. The replay calculator is not a production standings implementation.
4. **Collection access.** Confirm the approved source roster and a provider capable of complete pagination. Without it, partial/unavailable labels are intentional.
5. **Before any preview republish.** Complete and attach the fresh reconciliation for every existing saga. The retained capture records 14 legacy sagas, but only the Barcola manifest and cross-surface outputs are attached here. A fresh public-API attempt on 3 December timed out; a second retrieval route was also inaccessible. No preview or deployment was published.
6. **Snapshot retention.** Transfer audit snapshots are append-only at the application layer. No retention purge is implemented. Agree operational retention/backup policy before production growth requires one.

## Applying the schema

The repository currently uses `prisma db push`. The reviewed SQLite diff is also supplied at `prisma/a2-metric-integrity.sql` for a controlled upgrade from the exact supplied main schema. It rebuilds affected SQLite tables by copying existing rows, adds evidence tables, and removes fabricated defaults. Do not apply that one-time SQL repeatedly or apply both migration methods. Back up and test the actual database before deployment. No database has been changed outside disposable local fixtures.
