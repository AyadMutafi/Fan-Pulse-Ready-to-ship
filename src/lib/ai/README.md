# AI failure contract

Use the exports from `@/lib/ai`. `chat`, `webSearch`, `searchXPosts` and `readPage` report provider failures in their result objects. A provider response and a search snippet do not establish that an original post exists. Transfer publication additionally verifies native identity, author, event time and the specific claim.

`scoreSentiment([{content}])` returns `analyses` aligned with the inputs. Each entry is a validated analysis or `null`. Missing, duplicate, malformed, out-of-range and failed decisions stay null. Empty input text has no opinion. If all providers fail, `ok` is false and every analysis is null. A partial batch can have `ok: true` and null entries. Callers must inspect each entry.

```ts
const result = await scoreSentiment(posts)
const analysis = result.analyses[index]
const score = analysis?.sentiment ?? null
```

Never replace a missing analysis with 50, infer a neutral label, or count it as a classified post. A genuinely measured neutral opinion may have score 50. A measured score of zero is valid. Tests must distinguish both from null.

Transfer classification uses its own target-specific stance and exact text passage contract in `transfer-pulse/ingest.ts`. A failed decision makes the sweep incomplete and contributes no record to K. The previous complete snapshot remains dated. The bounded search adapters are discovery sources and cannot certify complete collection. Generic post tone must not be reused as a player-week performance assessment.

The legacy social, fan-talk, award composite and Fantasy sentiment outputs are withheld until their A1 input manifests are available. The pure player-week calculator is an authenticated replay utility for adjudicated inputs. It does not establish original identity, fixture timing, frozen source schedules or calibrated race adoption.

Run `npm run test:a2` for the contract fixtures, SQLite route checks and deterministic Barcola replay. These tests use synthetic input where indicated and do not claim successful live-provider coverage or eight-week calibration.
