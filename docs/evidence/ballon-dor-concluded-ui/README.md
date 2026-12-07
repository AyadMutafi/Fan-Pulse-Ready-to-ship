# Concluded Ballon d'Or UI verification

Prepared 7 December 2026. UI branch starts at main `f2f4a30704d34e88252c3a0f2bb558dcb4abbb40` and depends on PR #9 (`7243ba53c08ead33d86ca3b32bb93a0ad79bae6a`). PR #8 is untouched. No API or library source changes belong to this UI PR.

## What changed

The Home section reads its title, subtitle, tagline, ceremony text, reference date and next-race footer from `BALLON_DOR_FRAMING`. Local edition framing stays authoritative when the API fails, loads slowly or serves an old cached payload. There are no duplicated active-race copy fallbacks. The ARCHIVAL badge and historical trend label use `framing.status === 'concluded'`. Movers use muted styling; card-entry movement and shimmer placeholders were removed from this section. Loading and unavailable states contain no invented contender count or score. Scores are labelled app-internal composites, not official statistics or predictions. The library's static date is labelled an archive reference date, not a new observation date. Archival card backs replace the unrelated Pulse formula and Verified badge with an app-composite explanation; other card modes are unchanged.

Astra doctrine: **missing evidence must never render as an opinion**. A failed/empty response displays “Awaiting archived records — no ranking is available”; it does not instantiate static contender cards in the client. The shared framing is metadata, not evidence for a missing score.

## Contract checks

Before PR #9 merges:

```sh
BALLON_DOR_LIB_REF=7243ba53c08ead33d86ca3b32bb93a0ad79bae6a node --test tests/ballon-dor-concluded.test.mjs
```

After rebase onto its merge, omit the environment variable to test the working-tree library. Five tests pass: unchanged full 13-record array/scores and audit; direct constant framing with fixed date/additive fields; actual route execution with DB-present, empty-DB and DB-error boundaries, including cached responses. The DB boundary in these unit tests is stubbed; no production table is queried.

ESLint on the two changed components reports two existing `react-hooks/set-state-in-effect` errors (page session-ID and PlayerCard photo reset) on both main and this branch. No additional lint errors; the new test file passes ESLint. `git diff --check` passes. Existing Next configuration ignores TypeScript build errors; no full-app type-clean or production deployment claim is made.

## Rendered checks and screenshots

Six Playwright browser scenarios passed with no page errors: desktop, mobile (390px), loading, failed API, empty response and old cached framing. Each retains concluded edition copy; missing responses contain no ranking. Checks also cover horizontal overflow and absence of live/shimmer indicators in the section. These are **local integration screenshots**, not deployed screenshots. The isolated browser runtime was installed outside the repository; no dependency or lockfile changed. External portraits/logos were unavailable in this test environment. Tall capture viewports (1280×1800 and 390×2600) keep fixed app navigation outside the captured section.

- [Desktop concluded state](success-desktop.png)
- [Mobile concluded state](success-mobile.png)
- [Loading state](loading.png)
- [Unavailable state](error.png)
- [Browser check results](browser-checks.json)

## API evidence: do not confuse local and deployed

- `local-api-response.json`: actual HTTP 200 from the local Next integration server, combining main + the exact PR #9 library + this UI. The disposable database lacks BallonDorContender, so this capture exercises the real hardcoded fallback path. It includes `framing.status: "concluded"`, `framing.nextRace: "Fans' Choice — EPL pilot (coming soon)"` and `lastUpdated: "2026-07-22"`.
- `live-api-before-merge.json`: separate production response from `https://fan-pulse-ready-to-ship.onrender.com/api/ballon-dor`, captured before merge. It still has active copy and `lastUpdated: "2026-12-04"`; status/nextRace are absent. **A live response containing the new fields is pending PR #9 merge and Render deployment.** No fixture or local response is claimed as live evidence.

Local integration disables startup instrumentation solely in the disposable test checkout to avoid unrelated auto-seed/sync jobs. This test-only change is not in the PR. Production PostEmbedding/PulseSnapshot tables are not accessed; no db:push ran.

## Release order and known follow-ups

1. CTO technical review and CEO merge of PR #9.
2. Rebase this UI branch onto updated main, rerun the working-tree tests and review the evidence.
3. CTO review and CEO merge of this PR. Render auto-deploys on merge to main.
4. Capture the deployed response with both new fields, then verify desktop/mobile and failed-API rendering on the deployed UI. Do not mark production verification complete before observing it.

Stage-1 PR #9 re-review: PASS for the CTO's specified library invariants ([review](https://github.com/AyadMutafi/Fan-Pulse-Ready-to-ship/pull/9#pullrequestreview-6226051111)). Earlier DB provenance and voting-disclaimer observations remain disclosed for CTO disposition; this UI change does not certify score provenance or change contender facts. No edits were pushed to the ops branch.

Known upstream issue: `src/lib/epl-sentiment-scanner.ts:53` hard-codes Chelsea for every player; tracked separately by PR #10. No scanner change here. No R1 scoring, points, persistence or pilot UI is implemented.
