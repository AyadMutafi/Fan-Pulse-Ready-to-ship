# Multilingual player coverage

Run on Node 24 with `node scripts/player-coverage.mjs 17 [private-input.json]`. Replace 17 with the desired matchweek. The optional local object has two properties.

- aliases maps FPL IDs such as "fpl-123" to arrays of reviewed spellings in any script. The built-in examples cover five surnames only. Review transliterations for each squad and season.
- posts is an array of approved records with fixture (numeric FPL ID), author (stable pseudonym), text, time (UTC epoch milliseconds), url (direct X status, Reddit comment or supported Bluesky permalink), optional languages (array), parent (direct parent URL) and anchor (true for context-only posts). Include the parent record for reply matching. Keep inputs and outputs private.

Reports use actual minutes, sort sparse players first and generate manual X and Reddit searches. Each invocation requests one public Bluesky sample per started fixture with roster data within 48 hours of kickoff. A failed search is unavailable, not evidence of silence. There is no automatic X, Reddit or model spending. This is a one-shot command, not a background service.

Discovery accepts all languages. Name coverage depends on aliases. Compact-script substring hits may be ambiguous. Posts with multiple player matches are skipped. Parent-only attribution stays separate. Author and normalized text filtering reduce duplication. Priority bands count discovery leads only (0–2 priority, 3–9 threads, 10–29 expand, 30+ standard).

The 48-hour discovery horizon is independent of Day+1 eligibility. Review original text, exact timestamps, authors, stance, match context and platform eligibility before any future scoring integration. No sentiment classification, translation, database writes or publication.
