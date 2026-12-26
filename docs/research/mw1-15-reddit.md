## MW1–15 historical evidence audit · 2026/27

I opened 24 distinct Reddit comment permalinks, located the player references in the match discussions and joined them to 17 of 317 appearances (5.36%) across 13 of the 26 pilot players. Every week has a lead. Only MW5 and MW7 have leads for two players each. No week has enough coverage to compare a Top 5 or select an XI.

The sample is purposive and concentrated in a few clubs. A mention can involve multiple players or a live match (MW11). The short text fragments are lookup keys only. The sample cannot estimate fan sentiment, validate ranking quality or stand in for total post counts. No X data was added.

## Verification boundary

The public pages exposed relative ages. Exact publication UTC and the historical round cutoffs have not been reconciled. **Zero comments admitted for scoring.** Fixture dates come from the pilot archive and are never used as posting times. No edits to production data, frozen files, weights or locked editions.

## Reproduce

Run `node scripts/audit-historical-reddit.mjs` to validate comment URL structure, uniqueness and pilot appearance joins and list outstanding Reddit IDs. The offline check does not re-fetch links. With an approved Reddit Listing export, pass its local path as the first argument to match returned IDs, threads, communities, unedited text fragments and UTC timestamps. Keep raw exports private.

Next, compare timestamps with verified kickoff and the round deadline from actual final whistles, review context and account duplication, and expand collection across the eligible pool before any replay. This inventory cannot publish rankings.
