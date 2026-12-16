# Fan ratings · CTO review

**UI only. No edition is published by merging this change.** The MW15 JSON contains 11 match entries for that week among 317 match records for 26 players. The ratings and links describe FotMob performances. The file lacks per-player fan sentiment in basis points, evidence links to the fan reactions, and reviewed Best or Worst XI slots. The publication list remains empty.

## Screenshots

Ranked screens use fictional players and test-only inputs. The unranked list uses the existing watchlist. The XI awaiting case alternates missing URLs and missing sentiment. No test edition is included in the app.

| Surface | 390 light | 390 dark | 1440 light | 1440 dark |
| --- | --- | --- | --- | --- |
| Best XI | [View](xi-ranked-390-light.png) | [View](xi-ranked-390-dark.png) | [View](xi-ranked-1440-light.png) | [View](xi-ranked-1440-dark.png) |
| XI awaiting | [View](xi-awaiting-390-light.png) | [View](xi-awaiting-390-dark.png) | [View](xi-awaiting-1440-light.png) | [View](xi-awaiting-1440-dark.png) |
| Top 5 | [View](top5-ranked-390-light.png) | [View](top5-ranked-390-dark.png) | [View](top5-ranked-1440-light.png) | [View](top5-ranked-1440-dark.png) |
| Watchlist | [View](top5-awaiting-390-light.png) | [View](top5-awaiting-390-dark.png) | [View](top5-awaiting-1440-light.png) | [View](top5-awaiting-1440-dark.png) |

Additional Worst XI checks in dark mode at [390px](flops-390.png) and [1440px](flops-1440.png).

## Verification

- Chromium rendered the two React components with the project stylesheet, local crests and intercepted API responses. Screenshots are component crops. No live-site or full Next.js build claim.
- All 16 combinations above had zero console errors or uncaught exceptions. Checked viewport overflow, row overflow, interactive controls at least 44px in both dimensions and accessible rating names. Opened the pitch breakdown and generated the share preview. Switched to Flops and then an empty matchweek.
- The leading test player has weekly fan scores of 74 and 98, with independent match ratings of 0. The displayed average is 86, Thrilled. The rating uses the unrounded tier and discards fractional points for display so 79.99 stays Pleased at 79.
- `node --test tests/*.test.mjs` passed 26 tests. `bun test tests/totw-view.test.ts` passed five. TypeScript passed for the two component trees. ESLint passed on all changed TypeScript and test files.
- `npm run lint` reports 13 errors across nine other files. Running the same command in a clean worktree at a210da6 produced identical output after normalizing the worktree path. No rules were disabled.
