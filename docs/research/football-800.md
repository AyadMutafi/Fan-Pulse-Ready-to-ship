# Football sentiment pilot after #61

Keep the candidate offline. We tested 800 distinct comments from 138 public pages, using the first 100 Unicode characters of each normalized body. The manifest in tests/fixtures/football-800.json records language, source page, zero-based parsed ordinal, full-body SHA-256 and provisional label. No matching literal excerpts from the prior 28 were found. Do not infer independent authors or matches.

## Method

Public supporter discussions span multiple years and competitions. One site per language confounds language with topic and site. We preferred short, distinct comments, screened obvious unrelated material and retained questions, jokes and uncertain text. Language follows the community with screening, so code switching and ambiguous short replies remain. These are broad fan reactions, including team and manager opinions. They cannot establish EPL player attribution or Day+1 eligibility.

One AI reviewer assigned provisional labels before prediction, with no independent native speaker adjudication. Positive indicates approval or celebration, negative criticism or frustration, mixed opposing signals and unclear insufficient direction. The reviewer also developed the candidate and could see some longer context. This is an exploratory comparison. English lacks positive labels. Use a new blinded, independently annotated, match-separated sample before release.

The candidate extends football vocabulary and uses nearest-neighbour cosine similarity on character 2–4 grams of hand-labelled seed words. It learns no parameters from this sample. Candidate SHA-256 at evaluation was 8602017e141f2cbe335e94e0bf536ef5f5cfb33c76394326137951f590f2f5e8. Both models receive the same language hint. Negation, conflicting signals and questions often cause abstention.

## Results

Each row has 100 comments. Coverage is predictions divided by all comments. Micro precision divides correct predictions by predictions including guesses on unclear comments. Micro recall divides correct predictions by clear references including missed ones. A dash denotes no predictions. See football-800.json for confusion counts.

|Language|Clear|Baseline coverage / precision / recall (%)|Candidate coverage / precision / recall (%)|
|---|---:|---:|---:|
| fr | 59 | 6.0 / 16.7 / 1.7 | 10.0 / 50.0 / 8.5 |
| es | 29 | 1.0 / 0.0 / 0.0 | 4.0 / 50.0 / 6.9 |
| pt | 63 | 2.0 / 100.0 / 3.2 | 14.0 / 100.0 / 22.2 |
| en | 67 | 9.0 / 100.0 / 13.4 | 12.0 / 100.0 / 17.9 |
| it | 38 | 0.0 / — / 0.0 | 2.0 / 0.0 / 0.0 |
| ca | 64 | 3.0 / 66.7 / 3.1 | 14.0 / 71.4 / 15.6 |
| ar | 70 | 2.0 / 50.0 / 1.4 | 16.0 / 50.0 / 11.4 |
| ro | 40 | 1.0 / 0.0 / 0.0 | 6.0 / 16.7 / 2.5 |

Pooled baseline 15 correct of 24 predictions versus candidate 52 of 78. Both missed most of the 430 clear reactions. Only two Italian predictions, both incorrect. Portuguese and English had no observed errors among 14 and 12 predictions respectively, too few to establish reliability.

## Replay and discovery

Run from the repo root with Node 24 and Python 3. Use a fresh private cache outside Git. Respect site permissions and retention requirements. Delete temporary page copies after review.

```sh
set -eo pipefail
cache=$(mktemp -d)
node scripts/collect-football.mjs "$cache/pages" --discover
python3 scripts/fan-corpus.py "$cache/pages" | node scripts/score-football.mjs
python3 scripts/fan-corpus.py "$cache/pages" --discover > "$cache/candidates.json"
node --test tests/football-800.test.mjs
```

The one-shot collector samples linked pages automatically, up to three extra per host with a two-second per-host delay. It stops a host on errors. Offline link extraction found 149 additional URL candidates across eight sites, which may include aliases. A live one-page-per-site smoke test produced 95 unreviewed candidate excerpts. The full evaluation used the initial cached downloads. Replay requires identical comment bodies, even when their positions change. A changed or missing body blocks scoring. Discovery output contains private review candidates only, with no automatic labelling or promotion. No production scheduler, paid services, scoring changes or new evidence sources for live rankings.
