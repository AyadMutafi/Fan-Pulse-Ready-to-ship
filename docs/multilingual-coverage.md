# Multilingual discovery and local sentiment

Node 24, no model downloads or paid provider dependencies.

- Run once with `node scripts/player-coverage.mjs auto` or replace auto with an explicit week.
- Run `node scripts/player-coverage.mjs --watch` on a running machine for automatic current-week selection, roster refresh and sampling every 15 minutes after each cycle. Stop with Ctrl+C. This is a foreground worker, independent of the web process. Each successful cycle emits one JSON snapshot to stdout. No automatic storage, deployment or provider configuration.
- Optional private JSON input as the next argument accepts aliases keyed by FPL ID (arrays of reviewed spellings) and posts (array with fixture ID in fixture, stable pseudonym in author, text, UTC milliseconds in time, direct URL in url, optional languages array, parent URL and anchor boolean). Never commit private exports.
- Run `node --test tests/player-coverage.test.mjs` for offline regression checks.

All bootstrap entries receive a dictionary regardless of minutes, using registered names, display names, compact variants and accent folding. Only players with fixture minutes enter coverage. Five surnames have additional curated non-Latin variants. Every script is accepted for discovery, but exhaustive transliteration is unavailable. Shared aliases are suppressed. Review compact-script substring hits and ambiguous names manually.

Each started fixture with participants is sampled within a 48-hour discovery window. Public Bluesky search requests up to 100 recent tagged posts and replies per fixture. Reddit uses the existing match-thread collector only with REDDIT_APPROVED=1, REDDIT_NO_COST=1 and approved client ID, secret and user agent. The no-cost flag is operator confirmation, not a billing check. Reddit thread title search is English. X uses manual links or imports only. Check each fixture's provider status before interpreting absence. A failed source is not evidence of silence.

Local inference is a hand-built polarity lexicon for French, Spanish, Portuguese, Italian, Romanian, Catalan, English and Arabic. Direct mentions receive positive, negative, mixed (explicit terms) or review. Negation cues, conflicting signals and unknown terms yield review. Optional language hints constrain vocabulary. This is a baseline with no measured real-world accuracy. It can miss dialect, sarcasm and who an adjective describes. Context-only replies retain both links without a label. Priority thresholds 3/10/30 count leads only. No public scores, evidence verification, rankings or writes to locked data. Day+1 and platform eligibility remain separate checks.
