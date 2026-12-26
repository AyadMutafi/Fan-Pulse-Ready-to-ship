# Multilingual validation pilot · 26 December 2026

Baseline 7f03c19. Decision: retain human review. No scoring or training changes.

I selected short evaluative passages from public supporter forums and blog replies, assigning a polarity before running the baseline. Some searches explicitly used sentiment terms. The sample is purposive and includes different competitions and seasons. Multiple excerpts can share a comment, author or thread. These are 28 excerpts from 19 pages, not 28 independent votes. The Romanian coach example is marked separately. The original language and page link are in [the fixture](../tests/fixtures/fan-language.json). No usernames, credentials or full threads are stored.

| Language | Excerpts | Correct with hint | Wrong | Deferred | Correct without hint |
|---|---:|---:|---:|---:|---:|
| French | 6 | 5 | 0 | 1 | 4 |
| Spanish | 6 | 0 | 0 | 6 | 0 |
| Portuguese | 6 | 2 | 0 | 4 | 2 |
| Italian | 2 | 0 | 0 | 2 | 0 |
| Catalan | 2 | 0 | 0 | 2 | 0 |
| Romanian | 2 | 1 | 0 | 1 | 1 |
| Arabic | 2 | 1 | 0 | 1 | 1 |
| English | 2 | 1 | 0 | 1 | 1 |
| Total | 28 | 10 | 0 | 18 | 9 |

Player only: 9/27 classified with hints and 8/27 without. All other player cases were deferred. Zero observed errors among the few classified examples cannot establish accuracy. Labels are single-reviewer judgments (17 positive, 11 negative). Mixed reactions, sarcasm, neutral text and automated player attribution need separate evaluation. Short excerpts may omit negation and context. The model struggles with Spanish intensifiers and idioms, Portuguese informal praise and French terms whose meaning differs by language. Prioritize these before another independent sample with bilingual review and unseen threads.

## Reproduce on Node 24

- Run `node scripts/validate-fan-language.mjs` offline. The baseline uses the supplied language and then no hint.
- Run `node scripts/check-fan-sources.mjs > /tmp/rechecked.json` for live verification. Public HTML only, fixed hosts, no login, paid API or redirects. Requests are spaced per host. Exit 2 means incomplete coverage. Compare the output with the fixture. The final run reproduced all 28. Text presence does not prove author identity, exact timestamps or eligibility.
- For expansion, identify permitted public threads, read the surrounding exchange, record short passages with URLs and independent labels, then recheck. A blocked Romanian source was excluded. Never treat a failed page as a neutral reaction. The checker re-collects a curated sample and does not discover new posts autonomously.
- Run `node --test tests/fan-language.test.mjs`. Keep this fixture separate from production evidence. No Day+1, EPL roster or platform gate is satisfied by benchmark inclusion.
