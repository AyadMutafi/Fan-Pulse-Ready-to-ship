# EPL discussion sources

The [inventory](../scripts/football-accounts.json) groups 77 X profiles, 18 Facebook pages and 17 YouTube channels under 80 distinct people or outlets. A creator with several profiles appears once. The private report prioritizes documented watchalongs for seven days after broadcast. At review on 30 December 2026, 11 streams covered MW18 and six covered MW17. Reviewers can refresh fixture, start, end and video source after checking a new broadcast. Older and unconfirmed sources remain in reserve. This is an editorial shortlist. Focus is a topic hint, never evidence of fan location or language.

A YouTube stream establishes channel activity only. For instance, [Andy Naylor’s in-match X post](https://x.com/AndyNaylorBHAFC/status/2138020077194924495) and [WeAreTottenhamTV’s post-match video](https://www.youtube.com/watch?v=s_vDrcDrK10) both mention Marmoush, but only the former was published during play. For Wikidata references see P2002 for X and P2013 for Facebook. Recheck handles before relying on them.

## What runs

The free monitor finds links in Mastodon and Bluesky feeds. During play it inspects up to six recent linked X originals per round per scan through public embeds, checking status time, author and a fixture player match. It has no direct account timeline, YouTube chat or comprehensive reply feed. The private audit sets known X discussion starters aside. Facebook creation times remain unknown. Discovery gives no ranking credit.

The private report is a snapshot at scan time. Live results require an active FPL fixture and an original posted since kickoff less than 15 minutes ago. Tagged player posts must use the fixture code or a supported official tag. [#PremierLeague](https://www.youtube.com/watch?v=q2NAxZXM52w) and [#HCAFC and #HullCity](https://www.youtube.com/watch?v=_JlY8MIu0jE) were used by league and club channels in December 2026. Codes such as #TOTBHA are generated from home and away short names. A hashtag alone cannot establish freshness. Refresh after the next scan to see updated results.

The private index shows per-source counts. The shareable summary shows totals without handles or links. Two distinct original URLs for an unlisted handle trigger a review suggestion. Repeated sightings of the same URL do not qualify. Review the profile, football relevance and access permissions before adding any account through code review. Never assume a commenter is a supporter based on the parent account.

After review and checkout update, the existing no-agent job uses these rules on its next scan. Run `node scripts/free-monitor.mjs --offline` to rebuild private reports from existing checkpoints without network requests. Run `node scripts/free-evidence.mjs 18` for a read-only eligibility audit after a scan. Keep the checkpoint outside the repository. Earlier scans only retained X originals. Facebook observations start with the updated collector.

## Reddit access

[Reddit’s commercial use guidance](https://support.reddithelp.com/hc/en-us/articles/14945211791892-Developer-Platform-Accessing-Reddit-Data) requires permission and a contract. Request a no-cost pilot through the [commercial application](https://support.reddithelp.com/hc/en-us/requests/new?tf_42139884615700=api_request_type_enterprise_clone&ticket_form_id=14868593862164). Disclose planned club analytics, automated sentiment inference, attribution and excerpts, and confirm whether each use is allowed. Ask about rate limits, deletion handling, retention and redistribution. Do not accept charges or use a research exemption.

Do not enable collection until the scope and zero-cost terms have been approved in writing and implemented. Keep secrets out of Git, logs, screenshots and chat. The approved Reddit path requires REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET, REDDIT_USER_AGENT, REDDIT_APPROVED and REDDIT_NO_COST. The last two flags record an external approval decision and cannot grant access. This change does not set them.

## Automatic discovery priority

Each scan ranks the inventory using a rolling seven-day window over this and the immediately preceding private round, plus dated watchalong references. The private report shows the components. The following caps and weights are initial sampling heuristics, independent of the player rating formula.

| Observation | Points | Limit |
|---|---:|---:|
| Distinct fixture with a documented stream or a checked in-play X original naming a participant or using the fixture tag | 1 | 3 fixtures |
| Distinct player and fixture pair in those checked originals | 2 | 5 pairs |
| Qualifying direct reply to a public Mastodon post linking that original | 3 | 5 replies |

For each mirror require exactly one distinct recognized social link and a checked X original. A qualifying reply is a public, unedited, non-sensitive, non-bot direct response by another account, accepted by the private player filter and carrying a local positive or negative suggestion about the same participant within 24 hours of the original. Use at most one reply per weekly author digest across accounts in checkpoint order. These are potential fan opinions. They do not establish supporter identity or native X engagement. Zero observations may reflect limited access. No Facebook, YouTube or native X reply totals are inferred.

The report breaks ties by latest qualifying activity and name. Five of six fresh linked X checks use descending priority then newest status, with a sixth for another available source when possible. At most one of three public threads per fixture is reserved for the highest priority linked creator. Remaining slots use regular discussion ordering. Existing polling limits apply. Public summaries omit the source breakdown. No new model calls, publishing permissions or rating inputs are introduced.
