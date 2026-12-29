# Matchday collection monitor

This separate Node 24 worker runs on an existing private machine. No cloud runner, billing, API key, Render restart or Turso write is needed. Run one process per private directory. Nothing starts automatically on deployment.

- Run `node scripts/free-monitor.mjs --offline` for a local report from the checkout and existing checkpoints.
- Run `node scripts/free-monitor.mjs --mastodon 17` for one sample or `node scripts/free-monitor.mjs --mastodon --watch` for rolling collection every 15 minutes after each scan. The process must stay running. Stop with Ctrl+C. Without a platform flag only the sports feeds are read.
- Use source switches only where operator permissions and terms allow. [Mastodon public tags](https://docs.joinmastodon.org/methods/timelines/) sample one instance. Optional --bluesky searches public posts only. It returned 403 in our probe. No credential or proxy fallback. HTTP 401/403/429 stops that source for the scan. YouTube, forums and Reddit remain off pending permission. X links from mirrors stay separate. The collector never queries X. No commercial reuse clearance is implied.
- Check ~/.fanpulse-review/index.html locally. summary.html excludes source links. FP_PRIVATE_DIR overrides the destination outside the checkout. Keep it private and off shared drives. Only per-week review files contain source URLs and pseudonymous fingerprints. No post text is persisted. Checkpoints expire after 14 days without a refresh on a subsequent run. Remove the private outputs after review. Never serve them from the app.
- Optional aliases.json in that directory maps FPL IDs such as fpl-12 to arrays of reviewed nicknames or transliterations. Existing FPL names, accent folding and script variants are refreshed each run. The live matcher tests both squads for ambiguity and requires fixture minutes. The offline sample uses the original appearance-based matcher.
- Optional FP_DISCOVERY_CACHE points to the trusted private history-discovery cache (b, f, lN, mN-TAG, cN-TAG). Replay uses the checked-in MW1–15 deadlines. Omit this variable on a live worker. Never commit caches. Stored evidence counts in the dashboard are bundled inputs only. App ballots are separate.

## Interpretation

The worker checks fixtures started in the last 72 hours across week boundaries. It queries one page per fixture and club tag per selected source. It samples again until a successful post-cutoff scan. Rounds with long postponements or a machine outage may need a separate re-scan. Timings require matching completed fixtures and ESPN final events for the whole week. Unconfirmed times never authorize publication. Prior provisional rows outside the verified cutoff are removed. No historical lock is changed.

Model suggestions require agreement between the offline lexicon and football classifier. Abstentions, linked originals and player matches are research data only. Verify source identity, content, timestamp, fixture relevance and rights before any later promotion. No automated promotion exists here. The app accepts only its existing evidence types. Sample counts measure discovery, not representative opinions. Club tags may include unrelated matches. Repeated observations, copy and author caps are diagnostics. A source failure can leave older results on screen, so check last success and partial status.

Run `node --test tests/{free-monitor,history-discovery,history-replay,fan-language,player-coverage,day-one,fan-rating,social-week}.test.mjs` in Bash. Test records are synthetic and stay in memory.
