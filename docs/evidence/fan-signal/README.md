# FanPulse retest

## Updated all-player design

[Pulse Elite mobile](elite390d.png) · [desktop](elite1440l.png) · [Crisis Radar mobile](crisis390l.png) · [desktop](crisis1440d.png)

These four screenshots supersede the mixed-initial design below. The revised pitch requires 11 verified ratings and keeps the goalkeeper at the bottom. Browser fixtures exercised all 11 accessible emoji ratings per side, including zero, in both themes at 390 and 1440 pixels. Unassessed fixtures showed a preview list instead. The revised suite passed 35 Node tests. [Windows and WSL pilot](../../x-pilot.md).

## Earlier iteration

These screenshots use synthetic players and locally intercepted responses. They demonstrate visual states only. No Matchweek 15 assessment is claimed.

| State | Mobile | Desktop |
| --- | --- | --- |
| Best XI | [390 dark](best390d.png) | [1440 light](best1440l.png) |
| Worst XI | [390 light](mixed390l.png) | [1440 dark](mixed1440d.png) |
| Unrated | [390 light](initials390l.png) | Tested in both themes |

- Node 24, `node --test tests/*.test.mjs` passed 32 tests. Includes simulated provider errors, pagination, incomplete windows, zero, caps, invalid links and fixture rollover.
- `bun test tests/totw-view.test.ts` passed six tests, including suppression of prior opinion fields and exclusion of clubs with no completed result.
- ESLint on changed TS, TSX and MJS files passed. Full type checking has outstanding dependency and legacy errors in this partial environment, including bun:test declarations. This is not a clean repository build.
- Chromium, isolated client with intercepted requests. Home, Team of the Week, Fantasy, Transfers and Archive at 390 and 1440 pixels, light and dark. No horizontal page overflow or browser errors observed. The two axe rules checked in main were color-contrast and label-content-name-mismatch. The 34-card fixture requested zero player photos. Separate component checks covered Flops, player dialog, Escape, a simulated transfer vote, evidence missing and a measured zero.
- Local Next mobile check confirmed browser Back restored the homepage and title from the player watchlist. Full integrated run stopped by approval review over possible outbound Z.ai traffic. Later checks were offline. No production restart, paid collection, live editorial approval, or production release was tested.

See [operational gates](../../fan-signal-operations.md) before activation.
