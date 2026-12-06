# PR-B verification — 6 December 2026

Base: `main` at `95caca1cbb8e3fb58fb3f0ea168d42d75209c752`.
All screenshots and the exported PNG use **synthetic QA players in a disposable
SQLite database**, not live fan evidence. No fixtures are loaded by the app in
production. The 11 returned records are retained in `api-fixture.json`.

## Results

- AC1: `/api/epl/totw?latest=1` skipped completed MW35 with no eligible players
  and returned published MW32; a published MW37 was also found when temporarily
  inserted above the latest completed week. Explicit empty MW34 stayed empty.
  UI manual Next stayed at empty MW33. Five focused tests cover initial client
  fallback, lower bound, manual Flops selection, failures and missing sentiment.
- AC2: Best XI / Worst XI — Matchweek 32; no tournament strings in the component.
- AC3: Pitch precedes the ranked list; green/red glow follows the selected side.
- AC4: Click, Enter and Space open the four-component modal; Escape closes and
  restores player focus. The existing pulse endpoint responds 404 to namespaced
  EPL lookups. All four values remain Unavailable, and the gap is logged.
- AC5: Generated and downloaded a 1080×1350 PNG with the fixture names, formation,
  week, club crests, API-sentiment mood emojis and Fan Pulse watermark. Native
  share file/text payload, unsupported-share download fallback and clipboard
  text validated with browser API stubs. An actual OS share sheet needs a device
  smoke test. The image contains no invented scores, percentages or citations.
- AC6: At 320px, document width and scroll width both 320px; eleven player
  buttons at least 72px wide and 44px high, avatars at least 48px. Tap opens modal.
- `bun run lint`: main 19 errors, branch 18, **0 new errors**. The old TOTW
  effect error disappeared with the loading rewrite. Other baseline errors untouched.
- `bun run dev --hostname 127.0.0.1`: all browser checks passed, zero page
  exceptions. Expected 404s from the unsupported EPL pulse lookup are not
  fabricated into scores. Existing unrelated startup/API warnings remain.
- Repository-wide `tsc --noEmit` remains failing in pre-existing files. No
  diagnostics in the changed production files. This PR does not claim a clean
  global type check or repair the existing baseline.

`verification.json` records the browser version, UTC time, assertions and
viewport measurements. `desktop.png`, `mobile-320.png`, `flops.png`,
`pulse-empty.png` and `share-card.png` are the captured evidence.

## Reproduce

Use a fresh disposable database; never point these fixtures at a shared or
production database. With dependencies installed:

```sh
bun test tests/totw-view.test.ts
bun run lint
export DATABASE_URL=file:/tmp/totw-v2-qa.db
export TOTW_QA_DATABASE_URL="$DATABASE_URL"
bunx prisma db push
node tests/totw-seed.mjs
bun run dev --hostname 127.0.0.1
# In another terminal with the same variables and Playwright installed:
node tests/totw-browser.mjs
```

The browser runner normally uses Playwright's installed Chromium. In the
restricted verification host, Playwright used `@sparticuz/chromium` 158 via
`CHROMIUM_MODULE=/tmp/totw-browser/node_modules/@sparticuz/chromium/build/index.js`.
Prisma's schema was created with `prisma migrate diff --from-empty
--to-schema-datamodel prisma/schema.prisma --script` and SQLite executescript,
because `prisma db push` was unavailable in that host.

## Explicit gaps and scope

The current TOTW response has no player ID and `/api/pulse-score` only resolves
World Cup selections. The client sends `epl:<teamCode>:<playerName>` as a
namespaced lookup key; it is not a claim of an existing backend identity and
cannot map accidentally to a WC selection. Until the separate EPL mapping ticket
lands, the modal deliberately stays unavailable even if that endpoint returns an
unexpected success response. No pulse-score API or FPL code was changed.

Sharing uses local copies of 17 crests already mapped in `club-logos.ts`, with
source URLs and SHA-256 hashes in `public/crests/epl/sources.json`. This avoids
the CDN's missing CORS headers. Unknown/missing crests show club text/initials,
never an invented badge. Missing sentiment has no mood emoji. The existing
TOTW scoring backend and its evidence provenance were not audited or changed;
UI v2 renders supplied values without adding fallback scores.
