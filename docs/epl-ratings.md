# EPL match ratings · 2026/27

## Activate

1. Set `API_FOOTBALL_KEY` in the FanPulse Render service. Use an API-Football subscription that covers league 39, season 2026 and fixture player statistics. Confirm public display rights and request allowances. The provider key stays server-side.
2. Set a matching high-entropy `CRON_SECRET` on Render and in the GitHub Actions secrets for this repository. Reuse an existing shared cron secret if configured. The app uses its existing Turso connection and needs permission to create and write the new EplRatings2026 cache table. No vote rows are modified.
3. Deploy the merged branch. Run **Refresh EPL match ratings** manually from Actions for the first batch. Check the job response for completed, updated, failed and pending counts. Scheduled runs then check every 20 minutes between 11 and 23 UTC and hourly at other times. Execution times depend on Actions and Render availability.
4. Compare `/api/epl/ratings` coverage with the completed fixture count from the job, then open `/epl/ratings` and check both clubs and a substitute against the source. Confirm a second run does not duplicate appearances. After the next final whistle verify a new fixture appears. Repeat after a Render deploy.

## Operations

The worker requests the full league fixture list and fetches up to five due match reports per run. Budget for 50 schedule checks per day plus player calls, up to 300 requests per day during backfill. Use an appropriate quota before activation. Reports are keyed by provider fixture ID. Checked data survives redeployment. A ten-minute lock limits duplicate pulls. New matches precede historical fixtures. Incomplete reports are deferred an hour. Complete reports are rechecked at six and 48 hours from kickoff. Missing ratings are retried hourly in the first 12 hours, then weekly. Inspect failed jobs for access, plan, quota or source outages. A missing source score never becomes zero.

The public summary separates unique participants, externally rated players and players with weighted ratings. Players who did not play have no performance rating. A match needs a provider rating and either two reviewed player posts or an overall club vote average. The cron does not collect new social posts. Unmatched players use club sentiment if available. Historical reviewed posts are linked by club, opponent, date and unambiguous name. Reviewed provider rows use api- followed by the player ID. The FotMob archive covers unsynced club weeks while backfill is running. Check season rankings again once backfill completes.

Each match retains its own player ratings. For double weeks the latest eligible appearance counts once in the standings and weekly XI. The home standings use cumulative weekly points and display the average as an emoji. A full weighted formation takes precedence over provisional FPL selections when the necessary positions are available.

Disable the Actions workflow to stop polling without deleting data. Change the season, cache table, club list and pilot archive together for the next season.
