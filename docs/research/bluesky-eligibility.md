# CTO decision request · Bluesky evidence eligibility

2 January 2027 · Proposed decision: **retain private discovery only**. Merging this review cannot enable a platform. No new sources, paid reads, social training, publication, or change to earlier rounds.

## What a source change would buy

| 2026/27 | Bluesky records in checkpoint | Positive / negative leads | Distinct weekly accounts | Players | Players with ≥2 distinct accounts | Currently eligible |
|---|---:|---:|---:|---:|---:|---:|
| MW17 | 1,124 | 9 / 2 | 10 | 10 | 1 | 0 |
| MW18 | 438 | 9 / 0 | 9 | 9 | 0 | 0 |

The [original audit](mw17-18-origin-replay.md) sampled existing feeds. On 2 January a fresh, read-only replay of the 20 shortlisted posts reproduced all 20 lead labels using the current verifier. It rebuilt appearances and cutoffs, looked up the exact AT URIs, and matched account, time, content and fixture-specific player. This is repeatability, not independent confirmation of sentiment. An account may discuss several players. No cross-week account tracking.

All leads were English-tagged. Human review is still needed. The sample includes a welcome after a player's absence, a chant and an ambiguous man-of-the-match joke. These can be mistaken for assessments of performance. Selection from targeted feeds and a positive-heavy shortlist cannot establish a league-wide mood or precision across eight languages.

Counting any single lead would give an optimistic ceiling of 10 and 9 players before review. For a proposed independent-support check, require two different accounts per player per week. Even assuming all leads pass review, only one and zero players meet it. Both fall short of the [five-player publication requirement](../../src/lib/publication.ts). Distinct accounts do not establish independent people.

This sensitivity test is not the current scoring rule. [aggregatePosts](../../src/lib/fan-xi.ts) counts distinct allowed links, requires an excerpt and caps contributions by author. [buildPool](../../src/lib/day-one.ts) filters identities, requires proof and joins ballots separately. Both rely on postIdentity, which recognizes Reddit and X only. A generic HTTPS check is insufficient. Do not substitute or relabel URLs, pool different weeks, or change a locked result.

## Conditions for a future pilot

1. Confirm documented rights for commercial analysis, excerpt display, retention and removal, with zero-cost access. Public readability alone does not settle those questions. Authors retain ownership under [Bluesky terms](https://bsky.social/about/support/tos). Verify applicable terms before B2B use.
2. Bind the DID, record key and CID at discovery and again before display. Keep an exact-content digest and both created and indexed times inside the fixture window. The current verifier requires a CID on lookup but cannot compare it to a saved original CID. [AT URIs can change](https://atproto.com/specs/at-uri-scheme) and [records can be deleted](https://atproto.com/specs/repository).
3. Fail closed on changed, missing, labelled, quoted or reposted records. Demonstrate withdrawal of evidence and dependent public displays after removal, without silently recomputing history. Define a retention deadline and deletion procedure for each data class.
4. Require independent reviewers to confirm supporter context, named participant, match and stance. Hold disagreements, promotional feeds, copied posts, ambiguous humour and unclear targets. Test each language on a separate reviewed sample before enabling it. Report errors by language and sentiment. No evidence of multilingual accuracy follows from this sample.
5. Run a shadow comparison with and without the source, including author concentration and cross-platform duplicate checks. Require separate CTO and CEO release approval and rollback tests before changing source types, weighting, disclosures, or ingestion. No retrospective promotion.

## Reproduce aggregate counts locally

Set FP_PRIVATE_DIR to the private directory containing the 2026-17 and 2026-18 checkpoints, corresponding mw17/mw18-origin-summary and -review JSON files, and aliases.json if used. Run with Node 24.

```sh
node scripts/bluesky-review.mjs
node --test tests/bluesky-review.test.mjs tests/public-reactions.test.mjs tests/reaction-db.test.mjs
```

The offline report checks v4 input fingerprints and receipt consistency. It assumes trusted local files and cannot attest to current availability, review status or historical record versions. Never commit the private inputs.

## Separate Reddit dependency

Reddit acknowledged the commercial inquiry on 30 December. No written approval or zero-cost confirmation was found as of 2 January. Keep both flags off. See [Reddit policy](https://support.reddithelp.com/hc/en-us/articles/42728983564564-Responsible-Builder-Policy), [PR #70](https://github.com/AyadMutafi/Fan-Pulse-Ready-to-ship/pull/70) and [redditEnabled](../../src/lib/social-week.ts). If approved, record exact scope privately and verify historical reads, inference, public use and club reporting separately. Use a read-only dry run under approved limits with paid X access disabled. Escalate fees or ambiguous permissions before activation.
