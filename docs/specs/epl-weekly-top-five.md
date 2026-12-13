# Fans’ Choice — EPL Top 5

CEO-approved design direction, 12 December 2026. CTO review requested for the scoring and release contract. [Responsive preview](weekly-top-five-preview.html) · [R1 specification](r1-fans-choice-race.md)

## Current homepage and weekly verdicts

The homepage now shows season-to-date EPL standings from reviewed, closed matchweeks. This updates the original single-week homepage design below. Weekly blend weights remain 70% audited performance sentiment and 30% independently normalized match rating. Each assessed week contributes once, using a stable player ID across weeks. Both inputs are frozen to hundredths on the internal 0–100 scale. Equal cumulative totals share competition rank, including fifth place. An unassessed week contributes neither a rating nor an assessment to the mean.

The season emoji describes the mean fan sentiment across the player’s assessed race weeks. TOTW and FOTW display the selected matchweek’s audited sentiment only, including when an independent rating for the season list is missing. Public ratings use emoji with accessible labels. Matchweek numbers, appearances, rank, evidence counts and actual football scorelines remain visible. The MW14 shortlist is archival research. Its linked post labels describe individual opinions only.

The publication input is read-only and starts empty. A reviewed edition supplies stable player IDs, weekly evidence links, normalized inputs and approved XI slots. The production ledger, collection gates and Saturday scheduling remain subject to the release requirements below.

## Original weekly homepage proposal

Place the compact card at the top right beside the next fixture when both fit. Stack it directly below the fixture on phones and above club voting. Use the existing pitch-green accent and theme tokens. Label the card **Fans’ Choice — EPL Top 5**, show the Friday date as **Week ending**, and identify the pool as monitored EPL players. Rows show rank, player, club and a score out of 100. Each row opens a keyboard-accessible breakdown with the exact contributing fixtures, minutes, source, component scores, classified post and distinct author counts, slot coverage, collection dates and release ID. Give readers access to the method and previous editions.

This card measures one week. The concluded 2026 award retains its archival status. Season points continue under R1. Keep the EPL label until a wider roster, licensed ratings and cross-league/language coverage have been validated prospectively.

## Edition and eligibility

Use the versioned R1 roster and permitted EPL, UCL and senior international fixtures for its players. Verify player identity, club and minutes before each release. Score the whole eligible pool before ordering it. Freeze the home club as of the edition. Show competition and opponent in the breakdown.

The calendar is Europe/London, from Saturday 00:00 inclusive to the following Saturday 00:00 exclusive, by actual kickoff. The latter instant is the evidence cutoff. Publish the frozen edition on Saturday at **09:00 Europe/London**, equivalent to 09:00 UTC in winter and 08:00 UTC in summer. Resolve local boundaries before converting to UTC, including weeks that cross a clock change. Keep the original R1 UTC ISO-week ledger independent. Compute this edition’s audited sentiment from the correctly scoped evidence and author caps.

Include only information available by cutoff. As a proposed rule, if any eligible appearance for a player still has an open reaction window or ingestion grace at cutoff, withhold that player for this edition. This particularly affects Friday matches under R1’s full-time + 24h reaction window and further 24h grace. Never close a slot early or move a late match to a different week. Record the withheld reason and measure withheld rates by kickoff day and club in shadow trials. CTO must accept this tradeoff or revise the schedule prospectively before activation.

## Weekly score

1. **Fan sentiment (70%).** Use the audited R1 performance-opinion score S on 0–100. Include supportive, critical and explicitly balanced reactions. Equal weight per retained author, maximum three eligible posts per author/player/edition, deduplication and adjudication of spike flags. Exclude awards campaigning, off-topic posts, noise and uncertain targets. Require at least 20 retained performance posts, 10 distinct authors and 75% completion of scheduled collection slots. All requirements must pass.
2. **Independent performance (30%).** Obtain a provider’s final per-match player rating and verified minutes for every eligible appearance. Before launch record the provider, redistribution terms, supported competitions, player/fixture ID mapping, scale, conversion, allowed precision and version. Proposed conversion for a documented linear [a,b] scale is 100 × (rating − a)/(b − a). Validate the scale against the provider definition. Reject out-of-range or provisional inputs. P is the minutes-weighted average of converted ratings across appearances with positive verified minutes. A missing rating on one appearance withholds the whole player-week. A qualifying genuine zero stays zero.
3. **Composite** = 0.70 × S + 0.30 × P. Use exact quantities for sorting and round half-up to one decimal only for display. Order by composite, then S, then P. Exact ties share competition rank. For ties crossing the fifth display slot, show “Tied at #5” (or the actual shared rank) with a control revealing all tied players. Stable player ID orders tied names in the display only.

Example using synthetic inputs: normalized match ratings 80 for 90 minutes and 65 for 30 minutes give P = 76.25. With S = 85, the exact composite is 82.375, displayed as **82.4**. FPL form, ownership, direct club votes and the app’s existing sentiment-derived ratings are ineligible for P.

## Missing evidence and publication

| Condition | Reader experience |
| --- | --- |
| 1–4 eligible players | List only the qualified rows and show “Awaiting enough fan reactions” where reactions limit coverage. Use “Awaiting match ratings” for missing provider evidence. |
| No qualifying players | Show the week and the applicable reason. Omit scores and ranks. |
| Integrity hold | Withhold affected player and show “Under review” where appropriate. |
| Scheduled run delayed or failed | Keep the last published edition with its original date and “Latest edition delayed”. With no prior release, show “Awaiting first edition”. |
| Missing historical storage | Show “Awaiting restored race records”. Recover the approved immutable release. |

After storage approval, publish a single atomic release keyed by pilot, rules version and week ending. Freeze eligibility decisions for the full roster, exact components and weights, fixture IDs/minutes/ratings, evidence manifest, provider version, integrity decisions and cutoff. Record the actual publication timestamp separately. Reruns with the same manifest are idempotent. Conflicting input requires an audited superseding edition. An offline replay must reproduce the order, ties and displayed values. The product reads the published release for each request.

## CTO acceptance before activation

- A2 accepted and its audited sentiment available on the pilot inputs. Verify scanner relevance and independent source coverage.
- Independent ratings source approved for the monitored competitions and display rights. Verify joins, scales and minutes with known provider examples.
- Complete R1 calibration and test the blend on held-out weeks. Compare ranks under nearby weights, audit positions, Friday eligibility and exclusion rates. Retain the approved 70/30 default unless a prospective change is signed off.
- Item 13 resolved. Demonstrate durable backup and restore with release manifests and evidence before enabling writes.
- Test Saturday scheduling across both clock changes, retries after failure, missing fixture ratings, duplicate posts, real zeros, partial editions, fifth-place ties and immutable correction history. Verify the card on mobile, desktop and keyboard. CTO approval and CEO release decision precede activation.
