# EPL discussion sources

The [inventory](../scripts/football-accounts.json) lists 80 public profiles from 66 people or channels. It includes 66 X profiles and 14 Facebook pages. Selection is editorial and spans pundits, journalists, fantasy analysts, supporter channels and former players. It is not a measured popularity ranking. Focus is a topic or audience hint, never evidence of a fan’s location or language.

Each record identifies a published reference or a prior FanPulse registry entry. For Wikidata references, see P2002 for X and P2013 for Facebook. Handles can change. The list is for discovery and does not certify ownership, recency, availability or sentiment.

## What runs

The existing free monitor matches public post links encountered in Mastodon and Bluesky feeds. It makes no extra timeline requests. It cannot see all X or Facebook comments. The account that started a discussion has no special weight. The private audit sets known X discussion starters aside. Facebook links can never qualify for a score. Matchweek and fixture bounds apply to observations. An X status must also fall within the window. Facebook creation times remain unknown.

The private index shows per-profile counts. The shareable summary shows totals without handles or links. Two distinct original URLs for an unlisted handle trigger a review suggestion. Repeated sightings of the same URL do not qualify. Review the profile, football relevance and access permissions before adding any account through code review. Never assume a commenter is a supporter based on the parent account.

After review and checkout update, the existing no-agent job uses these rules on its next scan. Run `node scripts/free-monitor.mjs --offline` to rebuild private reports from existing checkpoints without network requests. Run `node scripts/free-evidence.mjs 18` for a read-only eligibility audit after a scan. Keep the checkpoint outside the repository. Earlier scans only retained X originals. Facebook observations start with the updated collector.

## Reddit access

[Reddit’s commercial use guidance](https://support.reddithelp.com/hc/en-us/articles/14945211791892-Developer-Platform-Accessing-Reddit-Data) requires permission and a contract. Request a no-cost pilot through the [commercial application](https://support.reddithelp.com/hc/en-us/requests/new?tf_42139884615700=api_request_type_enterprise_clone&ticket_form_id=14868593862164). Disclose planned club analytics, automated sentiment inference, attribution and excerpts, and confirm whether each use is allowed. Ask about rate limits, deletion handling, retention and redistribution. Do not accept charges or use a research exemption.

Do not enable collection until the scope and zero-cost terms have been approved in writing and implemented. Keep secrets out of Git, logs, screenshots and chat. The approved Reddit path requires REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET, REDDIT_USER_AGENT, REDDIT_APPROVED and REDDIT_NO_COST. The last two flags record an external approval decision and cannot grant access. This change does not set them.
