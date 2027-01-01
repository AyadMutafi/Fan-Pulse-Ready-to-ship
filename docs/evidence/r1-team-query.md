# EPL team-query prerequisite — 7 December 2026

Base: main f2f4a30. Branch: fix/epl-scanner-team-query.

The scanner now resolves `teamCode` through `findEPLClub` and searches its full club name. Unknown codes reject before invoking X search; the batch caller records an error and skips its DB update. Lowercase codes are supported. No dependency or lockfile changes.

Validation: `node --test tests/epl-scanner-team-query.test.mjs` — 4 passed. The actual scanner was exercised with mocked provider and scorer boundaries for Bukayo Saka/Arsenal, Erling Haaland/Manchester City, Cole Palmer/Chelsea, and an unknown code. Fixture posts mentioning each intended team reach the scorer. These are explicitly synthetic test fixtures, not live source evidence. Targeted ESLint and `git diff --check` pass.

Live local attempt: the actual `searchXPostsGeneric` provider was invoked through `scanPlayerSentiment('Bukayo Saka', 'ARS', 14)`. Query: `Bukayo Saka Arsenal EPL matchweek 14 fan reaction`. Provider returned `XAI_API_KEY not configured`, zero returned posts. **Live verification that returned X posts mention Arsenal remains NOT COMPLETED.** Do not certify production data readiness from the unit fixtures. Re-run with an authorized configured provider; retain dated query, original returned URLs, actual team-mention counts and rejected off-target samples before clearing this acceptance item.

Integration constraints:

- PR #5 owns missing-data/null semantics in this same file. Preserve A2's null/Awaiting behavior when integrating; this fix does not certify the legacy scoring or neutral defaults on main. No changes to the A2 branch were made.
- The dictionary is incomplete (e.g. Nottingham Forest); unresolved codes fail closed rather than being mapped to Chelsea. Complete verified mappings before activating the full race whitelist.
- Correcting the query does not establish post identity, pagination, target classification or complete coverage. A bounded 10-post search cannot satisfy R1's 20-post threshold or collection-slot contract.
- Previously stored LeaguePlayer.sentiment samples are not repaired by this change. Do not reuse their values for R1; collect new audited evidence after the applicable gates clear. No production rescan, overwrite or invented backfill was performed.
