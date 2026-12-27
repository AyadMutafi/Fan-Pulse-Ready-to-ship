# Expansion and volunteer review after #63

Research only. The local binary classifier was refitted on 177 machine-labelled comments. No human ballots have been received. No new accuracy estimate. Never use these excerpts as matchweek evidence or evaluate the refit on its own training rows.

|Language|New candidates|Added positive|Added negative|Total positive|Total negative|
|---|---:|---:|---:|---:|---:|
|Arabic|9|2|2|27|5|
|Catalan|8|2|0|16|8|
|English|12|7|0|7|28|
|Spanish|11|2|0|4|8|
|French|28|2|5|6|17|
|Italian|16|1|1|3|8|
|Portuguese|9|5|1|16|12|
|Romanian|11|1|2|5|7|

We targeted gaps using football terms and screened supporter discussion excerpts from 58 pages. This convenience sample does not estimate population sentiment. An optional English discovery request returned HTTP 403. The collector stopped that host and we used only successfully retrieved pages, including separately cached late match-thread pages. No failed content was imputed. Each new manifest item gives the parsed ordinal, SHA-256 of the full normalized body, provisional AI label and blind local BERT decision on up to 155 characters. Compared with #63's 100-character excerpts, longer excerpts allow more context but can still truncate an opinion.

Of 104 candidates, 33 polar agreements were added. We withheld 57 abstentions and 14 disagreements. All 32 provisional mixed comments are among those 71 withheld. Human review includes the entire new sample, hiding selection status. The 48 prior evaluation hashes remain reserved. Existing English positivity and Arabic negativity gaps narrowed. Italian and Spanish positives remain scarce. Seek more clubs and matchweeks before any rollout.

## Volunteer protocol

Recruit two consenting adult native speakers per language from different supporter communities, plus a third where needed. Potential introductions include [Liverpool Europe](https://www.liverpoolfc.com/official-liverpool-supporters-clubs/find-olsc/europe), [Liverpool Africa](https://www.liverpoolfc.com/official-liverpool-supporters-clubs/find-olsc/africa) and [Barcelona supporter clubs](https://www.fcbarcelona.com/en/club/members/supporters-clubs). No affiliations, commitments or outreach are implied.

A coordinator should verify language background directly, including familiarity with relevant dialects and football slang. Check comprehension of the English task instructions. Ask volunteers to explain two unrelated football examples in their own language before assignment. Keep a private one-person-one-code roster mapping random codes to language codes. A code alone cannot prove identity. Check each return against its assigned sender. Do not recruit the original authors to label their own posts.

Send A and B privately to different people after permission, never with the manifest, model answers, or each other's replies. Each packet is randomized, works offline and asks for consent. Keep original ballots separate. Collect C independently when needed. Where A and B disagree, accept C only if it matches one. Three distinct votes stay unresolved. Report pair agreement with sample size. Review mixed, unclear and excluded items separately. Human decisions stay outside training until CTO audit. Do not publish raw text, volunteer details or votes. Delete private data once the agreed review period ends.

Suggested invitation

> Would two native-speaking football supporters be interested in independently reviewing 8–28 short fan reactions for FanPulse? The task is voluntary, unpaid and offline. Some comments contain profanity. You can withdraw before submitting. Please reply privately for details about how the research labels will be used.

## Local replay

Use the isolated Node and Python setup and pinned weights from [the offline pilot](../offline-sentiment.md). Use a fresh private directory and respect source access restrictions. Run from the repository root.

```bash
set -euo pipefail
umask 077
ml=scripts/football-ml
node scripts/collect-football.mjs "$cache/train-pages" --training
python3 scripts/fan-corpus.py "$cache/train-pages" > "$cache/original.json"
w="$cache/expanded"
python3 "$ml/expand.py" prepare "$cache/train-pages" "$cache/original.json" "$w"
node "$ml/signals.mjs" "$cache/model" < "$w/inference.json" > "$w/signals.json"
python3 "$ml/expand.py" fit "$w"
python3 "$ml/native.py" pack "$w/blind.json" "$w/packets"
# Optional separate replay of blind BERT decisions
node "$ml/blind.mjs" "$cache/second" < "$w/second.json" > "$w/check.json"
# After authenticated returns, optionally append a third ballot path
python3 "$ml/native.py" merge "$w/blind.json" roster.json A.json B.json
```

The private training file uses language, digest, label, excerpt and source URL. The previous #63 evaluation remains unchanged. Run tests with node --test tests/*.mjs and python3 -m unittest discover -s tests -p 'test_*.py'.
