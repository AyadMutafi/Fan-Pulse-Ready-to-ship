# Barcola reconciliation evidence

Reference capture: 1 December 2026 at 04:44:41 UTC (list) and 04:44:46 UTC (detail). Offline A2 replay verified on 3 December 2026. All displayed output timestamps deliberately retain the capture cutoff, rather than using the replay/request time as a source refresh.

| Surface | Output |
| --- | --- |
| Public list | [list.json](list.json) — the unverified saga is excluded |
| Saga detail API | [detail.json](detail.json) |
| Saga detail component | [detail.html](detail.html) |
| Collectible component | [collectible.html](collectible.html) |
| Share image | [share.svg](share.svg) |
| Native share text | [native-share.txt](native-share.txt) |
| Redacted observed input | [manifest.json](manifest.json) |

Snapshot `59f8a0c9902d8e7e05ed06587f9d2640d74d1baf2dcb24fe6d55e0af02a94410` is common to detail, collectible, image and native text. The list excludes this subject because it has no currently verified original report.

The stored-post response was empty, but the capture provides no complete social sweep. Therefore social collection is **unavailable**, not a measured zero. The observed ballot is empty, giving **0 votes · Be the first to vote**. The placeholder report candidate is excluded, giving **0 verified reports**, with no journalist attribution. Legacy buzz 50 contributes nothing.

A separate synthetic acceptance fixture supplies a complete successful empty sweep and verifies **0 posts · Awaiting fan reactions**. That fixture must not be described as a real Barcola source collection.

Reproduce with `node --import tsx scripts/replay-a2-barcola.tsx`. This executes the actual list/detail handlers in a disposable SQLite database and renders the actual React components, SVG function and native-text function. It compares all six files exactly. Only maintainers intentionally refreshing reviewed evidence should use `--write`.

This bundle contains no private author or ballot identifiers and does not publish a preview. A fresh full-cohort reconciliation remains required before republishing one. It is not live-provider or historical-calibration evidence.
