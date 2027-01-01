# MW17 and MW18 evidence review, 1 January 2027

The private verifier previously fixed the checkpoint name, author digest and fixture lookup to MW18. This omitted MW17 from this specific original-post review. Correcting that does not make either platform eligible for publication.

## Reproduce from the private 2026/27 checkpoints

Use Node 24 with FP_PRIVATE_DIR set to a private directory outside the repository containing the original 2026-17.json and 2026-18.json discovery files. Preserve the original checkpoint and optional aliases.json. A new scan samples changing feeds and cannot recreate an old sample exactly.

```sh
node scripts/recovery-report.mjs 17 18
node scripts/public-reactions.mjs 17
node scripts/public-reactions.mjs 18
node --test tests/*.test.mjs
```

Repeat a command with pending batches. The CLI allows 40 origin requests per invocation, with up to 25 Bluesky URIs per request. The existing free-monitor job checks three batches per week per tick. Calendar, appearance and whistle requests are additional. Completed post-cutoff results are reused for unchanged inputs. Separate mw17-origin-* and mw18-origin-* files hold private receipts, aggregate results and review queues. Never commit those files.

## Results

The recovery run used the saved cohorts and an additional bounded sample of match-tag pages on mastodon.online, mstdn.social and mas.to through the existing pageJobs, chunk and ingest functions. Of 30 page jobs per week, 20 per week succeeded. The expanded sample added two MW17 discovery records and 14 linked X originals across the two weeks. Failed pages limit coverage. No paid reads or Reddit access were used. All cutoffs are exclusive.

| Check | MW17 | MW18 |
|---|---:|---:|
| Day+1 cutoff UTC | Dec 28 20:52:38 | Dec 31 22:17:45 |
| Participants | 306 | 308 |
| Discovery records | 1,368 | 487 |
| Linked X originals | 88 | 132 |
| Discussion or watched accounts | 83 | 130 |
| No participant alias | 3 | 1 |
| Multiple participants | 1 | 0 |
| Other attribution failure | 1 | 1 |
| X candidates for human review | 0 | 0 |
| Mastodon and Bluesky inventory | 1,172 | 446 |
| Positive review leads | 9 | 9 |
| Negative review leads | 2 | 0 |
| Players with leads | 10 | 9 |
| Newly publishable reactions | 0 | 0 |

Linked originals and discovery records can overlap. The origin inventory excludes forums and includes records rejected before network access. MW17 had 37 missing identities or exact content hashes, 11 unsupported origins and two failed identity comparisons. Never reconstruct a missing hash from current text. MW18 had five failed identity comparisons.

Only English-tagged posts reached the private shortlist. The eight-language tests exercise synthetic statements and ambiguous cases. They do not establish real-world accuracy or a multilingual increase. A matching author digest identifies the same account across reads within a round. It cannot prove supporter status. Keep the existing Reddit and X publication requirements, independent review and closed snapshots unchanged.
