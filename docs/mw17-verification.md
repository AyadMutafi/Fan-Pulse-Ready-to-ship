# Free candidate verification

This is a private review tool. The public boards continue to require the original evidence checks in `src/lib/fan-xi.ts`. An account mention, a matching source record and a sentiment prediction are three different observations. None writes an award, vote, lock or database row.

## Running it

Use the existing private checkout with Node 24. The Hermes no-agent job launches the Mastodon scan and its community readers. Once a checkpoint contains a post-cutoff scan, an idle tick rechecks one eligible round. The worker gives live scans priority. It retries partial source reads up to twice more at least an hour apart. There is no second cron job. Only locally installed model weights are used. The report says when rules alone ran.

To recheck a saved cohort without discovering new candidates, run the following in the checkout.

```powershell
node scripts/free-monitor.mjs --verify 17
```

The default checkpoint is `~/.fanpulse-review/2026-17.json`. Keep it private. Its ordered candidate fingerprint binds the results to URLs, fixture and player IDs, timestamps, author and content digests, and language metadata. The verifier refuses a changed round, missing cutoff or incomplete appearance data. It replaces the audit only after checking the candidate fingerprint again. The initial discovery suggestions are preserved. The aggregate report at `summary.html` excludes raw posts, account identifiers, digests and candidate URLs. Only `index.html` includes per-link results. The existing discovery worker removes private checkpoints after 14 days without a scan.

If there is no saved cohort, the following commands perform a fresh replay. Use a separate private directory for a new sample when preserving an earlier run. Feeds change, so a replay cannot prove that it contains every original URL.

```powershell
node scripts/free-monitor.mjs --mastodon 17
node scripts/free-monitor.mjs --verify 17
```

## What gets checked

- Rebuild the appearance list using the FPL live fixture minutes. Recompute Day+1 from the validated full-time events. Use the interval from the player's fixture kickoff up to, but excluding, the round cutoff.
- Resolve Bluesky post identifiers in groups of 25 through the fixed public AppView endpoint. Reject account labels, missing or changed records, ambiguous names, author mismatches and late indexing. Re-read the bounded Mastodon and community feeds and match the same canonical links. A missing link stays unresolved. Feed disappearance does not prove deletion.
- New discoveries store a SHA-256 digest of the decoded text in addition to the normalized one. Legacy normalized-only matches are reported separately because punctuation changes may not be detectable. Neither kind proves the author is a fan.
- Keep one entry per URL and reject repeated normalized text and repeat authors per player. Private sentiment requires a named target. Unclear, conflicting and sarcastic wording may remain unclassified. A suggestion is neither a reviewed label nor an accuracy measurement.
- The 80% target is the ceiling of 0.8 times the number of distinct participants. Count a player once. Never count event templates, group discussions or unclassified references as rated players.
- Manual deep replays can read up to 24 pages per club feed and one page each from at most four public contributors per club, bounded at 80 total. Only in-window named posts with football context or early replies are considered. No saved URLs are used as arbitrary fetch destinations. Do not upload the private directory.

## Test

```sh
node --test --test-concurrency=3 tests/*.test.mjs
python tests/test_free_hermes.py
```
