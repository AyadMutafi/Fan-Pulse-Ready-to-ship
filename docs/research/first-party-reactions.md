# Private reactions and Reddit access

## Reporting migration

After CTO approval, test on a copy of the dedicated votes database with the real schema. Take a backup. Run Node 24 with TURSO_DATABASE_URL and TURSO_AUTH_TOKEN supplied privately to the operator process.

    node scripts/reaction-db.mjs --install

Use the existing database containing FanVote and PlayerBallot. Never rerun the empty database installer. The transaction creates views, three triggers and ReactionDay. A rerun preserves prior days. No scheduler or external API is needed. Verify a vote edit changes the standing without incrementing the ballot count. Monitor write time because each club edit recomputes its group. To stop future snapshots, drop only the ReactionDay_INSERT, ReactionDay_UPDATE and ReactionDay_DELETE triggers. Retain the source ballots.

- ReactionDay holds UTC closing standings on days with activity, starting with the installation baseline. Carry forward only for a clearly labelled standing. Never infer past days or sum consecutive snapshots. A deleted last vote leaves no current row.
- ClubReactionCounts and ClubReactionReasons reflect current club ballots only. PlayerReactionCounts groups the existing ballots by season, week, fixture, player, club and stored mood. Counts describe browser ballots. They cannot establish unique supporters.
- All views are internal. No public exports, individual profiles, or customer access. Restrict database credentials. Review retention, consent and small-group disclosure before any external reporting. Keep Vote First, Reveal Later and all existing evidence requirements. None of these views supplies a verified post or a ranking input.

## Commercial request draft · pending, no access assumed

[Official Reddit form](https://support.reddithelp.com/hc/en-us/requests/new?tf_42139884615700=api_request_type_enterprise_clone&ticket_form_id=14868593862164) · [Developer access terms](https://support.reddithelp.com/hc/en-us/articles/14945211791892-Developer-Platform-Accessing-Reddit-Data)

Subject — FanPulse request for a zero-cost commercial API evaluation

FanPulse is a Premier League fan sentiment app with planned commercial reporting for clubs. We seek written permission for a limited, read-only, zero-cost pilot covering public r/soccer match threads and comments for 2026/27 matchweeks 1–15 and subsequent matchdays. We would verify timestamps and source links, classify player sentiment locally using an existing model and evaluate aggregate club and player trends. We request guidance on whether linked short excerpts and aggregate metrics may be shown in the consumer app and whether aggregate club reporting is permitted. No private communities, user profiling, model training or raw-data resale are requested. Please specify allowed endpoints, limits, attribution, storage, deletion and contract requirements. We cannot accept paid access or automatic conversion. Please decline if a no-fee pilot is unavailable.

Leave REDDIT_APPROVED and REDDIT_NO_COST unset until the owner has written authorization, any required agreement, confirmation of zero fees and implementation of all applicable conditions. Limit collection to approved uses. Supply OAuth credentials via secrets only. Never represent this commercial project as academic research.
