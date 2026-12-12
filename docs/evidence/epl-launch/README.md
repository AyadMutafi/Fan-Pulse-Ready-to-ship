# Fan Pulse launch review · 12 December 2026

**Ready for CTO review. Hold public launch.** This work targets the Premier League matchday experience on main at `f2f4a30`. No production configuration, billing, migrations or deployment changed.

## Local evidence

The screenshots use a disposable SQLite copy, simulated match rows and an example vote. These fixtures are browser tests only. Neither the schedule nor the player data in these screenshots should be used for publicity.

### Compare the interaction

The left column shows the previous PR revision at `45fb6a4`. Both versions used the same controlled fixture and blocked third-party images.

| Before | Revised |
| --- | --- |
| ![Old mobile carousel](before-mobile.png) | ![Six clubs and local kick-off](launch-mobile.png) |
| ![Old Fantasy list](before-fantasy.png) | ![Sortable goalkeeper shortlist](launch-fantasy.png) |

| Dark theme with a second fixture | Club vote |
| --- | --- |
| ![Dark matchday](ui-dark.png) | ![Fulham ballot](ui-ballot.png) |

![Desktop with no confirmed kickoff and a saved vote](launch-desktop.png)

![Personal Arsenal vote card rendered by the local API](ars.png)

## Verification

| Check | Result |
| --- | --- |
| `npm run build` | Passed on Node 24 and Next 16.4.6 with the existing dependencies. Next skips type validation. Edge runtime and file tracing warnings remain in the build output. |
| `node --test tests/matchday.test.mjs tests/launch-api.test.mjs` | 13 passed. Includes strict compilation of the matchday helper, vote confirmation, missing scores, club-level FPL evidence, health failure and actual scorer payload shape. |
| ESLint on changed TypeScript and both new tests, plus `git diff --check` | Passed. |
| `tsc --noEmit --incremental false` | Failed. Main produced 166 errors, this branch 157. No new diagnostic locations. Existing examples, scripts and unrelated application code still need attention. |
| Standalone production server | Health, stages, recent matches, fan votes and all three tested Fantasy endpoints returned 200. No club votes gave empty recommendation lists. A valid Arsenal vote generated a PNG. A missing score returned 400. The local environment had no admin credential for startup sync, so the FPL rows came from the disposable database. |
| Local Chromium at 390 × 844 and 1280 × 900 | Passed the walkthrough below. No uncaught page errors. Third-party images were blocked. Bundled crests loaded. A second pass deliberately blocked the local Newcastle crest to verify the fallback. |
| Separate integration copy | Built with #9, #10, #15 and #16 source changes plus the adapted #13 archive UI. All 28 tests in the two launch suites and the archive, scanner and club coverage suites passed. The browser walkthrough also passed, including archive visibility, the fixed 2026-07-22 date and replacing a transfer vote without increasing the count. No branches were merged. |

### Reproduce the walkthrough

1. Use a disposable database with saved FPL players and no fan votes. Run the standalone build on localhost. Keep provider credentials out of the test environment.
2. In a browser test, return a future fixture from `/api/epl/upcoming`, a completed goalless match from `/api/recent-matches` and no posts plus an internal error string from `/api/fan-talk`. Check local kick-off time, the actual 0–0 and no inferred mood.
3. Return 429 on the first vote. The dialog must stay open and no confirmation or card should appear. Let the next two votes reach the disposable database. Change 75 to 25 and confirm the count stays at one.
4. Expand reactions. Check the exact fixture ID travels with the request and that the error details stay private. Switch to Fantasy, filter goalkeepers and refresh. Check Back returns to Home.
5. Return no fixtures, switch to dark mode and check the desktop view. Visit weekly XI, Archive and Transfers, then an unknown hash. Confirm Home returns. Inspect narrow and wide layouts for horizontal page overflow.

### Additional UI checks

- Verify six visible clubs at 390 × 844. Expand All clubs, open Fulham, press Escape and check that keyboard focus returns to Fulham. Check the current vote is marked when reopening the ballot.
- Expand and close More fixtures. Switch themes, filter goalkeepers and sort Form, Points and Owned in both directions. This sorts the returned ownership shortlist only. A shared local sync date appears once. Mixed dates stay with their rows.
- Chromium passed the additional walkthrough at 320 × 568, 390 × 844, 768 × 1024, 844 × 390 and 1280 × 880. At 320 px, test 125% root text size with reduced motion and long club names. Check the ballot scrolls. Simulate a fixture failure, then retry with a good response.
- A browser frame capture of the mobile flow exposed a blank club title during dialog exit. The dialog now retains the selected club through dismissal. Physical device checks for safe areas, system Back and animation performance remain outstanding. This run used browser viewports only.

## Label checks for issue #18

- The same five bands drive the club mood emoji and Fantasy explanations. A 43/100 rating stays worried, including when FPL form is excellent. Ownership and the captain composite have separate labels.
- The duplicated Home transfer strip was removed. The remaining list and detail use one reactions panel. Legacy buzz totals and defaulted percentages cannot establish neutrality. The panel requires a fresh classified sample with consistent category totals and a collection window. It reports missing contributor metadata explicitly.
- The current main API has no reconciled sample. Until A2 supplies it, readers see the awaiting state and can still cast a separate direct vote. The exact counts come back from the vote endpoint, including after replacement.
- After integrating A2, check its snapshot contract and add the distinct author count upstream. The current A2 proposal exposes original post counts, which cannot establish distinct authors. Recheck #17 using a fixture-specific replay before public release.

## Release decisions for the CTO and CEO

- [ ] Reconcile #9 and #13 first. The launch page carries forward the archive presentation and only offers the award section when the static framing is concluded. A local comparison found overlapping page edits with #13. Rebase after that work lands, preserve the matchday shell and rerun the archive tests.
- [ ] Integrate #10 and #15 before enabling EPL scans. The unmerged main query still hard-codes Chelsea. The local tests use controlled responses and do not verify live posts. Keep #16 for the weekly XI evidence fixes.
- [ ] Reconcile A2 (#5) separately. It overlaps the home page, transfers, scorer, Fantasy and vote APIs. Its evidence rules take priority over legacy scores and seed data. Do not release legacy transfer metrics or use a club vote as an individual rating. Draft #8 is an independent home design and needs a separate product decision.
- [ ] Verify durable storage across a restart with a disposable vote and snapshot. Confirm recovery from backup and the production FPL sync timestamp. No schema push was performed. Keep the race closed.
- [ ] Confirm server-side `XAI_API_KEY` access to xAI Responses with `x_search`. Run #14 and the #10 live Bukayo Saka / Arsenal check after access is funded. Inspect source URLs and club relevance. Missing posts must stay unscored.
- [ ] Rebuild on the final combined commit, review the TypeScript baseline, repeat the mobile walkthrough and obtain CTO sign-off. CEO controls merge. Monitor Render health, fixture freshness and a repeat vote after deployment.
