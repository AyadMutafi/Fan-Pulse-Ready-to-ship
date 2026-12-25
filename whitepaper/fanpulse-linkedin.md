# How We Built FanPulse's Team-of-the-Week Engine: Fan Votes, Small-Sample Statistics, and Integer Programming

*Adapted from our engineering white paper: "Decision Science for Fan-Powered Football Awards: Integer Programming Team-of-the-Week Selection and Empirical-Bayes Ranking Boards in FanPulse" (December 2026).*

Every week, football platforms publish "Teams of the Week." Most are built one of two ways: fans vote freely, or an editor picks a team behind closed doors. Both work --- and both have a trust problem. Fan votes at weekly granularity are tiny, noisy samples. Editorial picks are opaque.

FanPulse does something different, and we wrote it down.

## Three layers, one promise: every pick is auditable

**Layer 1 --- Crowd signals.** Fans vote daily on players. From those votes we publish two Top-5 boards per gameweek: **Most Hyped** (who the crowd is talking about) and **Most Trusted** (who the crowd actually trusts, ordered by Wilson score lower bounds, so a loud minority with 10 votes cannot impersonate a consensus).

**Layer 2 --- Constrained selection.** A composite player score (50% shrunk fan sentiment, 30% match rating, 20% allowlisted evidence --- the community voice is the loudest signal by design) feeds an integer program that picks the Team of the Week: exactly 11 players, one goalkeeper, 3-5 defenders, 2-5 midfielders, 1-3 forwards, at most two players per club, and a 60-minute eligibility gate. There is also a **Flop of the Week**: the single-player mirror of the Team, picked under the identical evidence gate --- because an anti-award needs even stronger protection from small-sample noise than an award. The optimizer's XI ships as a separate, clearly labeled board. It never overwrites fan-generated content --- optimization augments the crowd; it does not replace it.

**Layer 3 --- Explainability.** Every selection ships with a weights panel, a binding-constraint report, and leave-one-out re-optimizations: for each selected player, we re-solve without him to show his marginal value and who would have replaced him.

## Why naive Top-5 lists lie

A player with 40 votes at 80% approval is not reliably better than a player with 8 votes at 87.5% approval. So we shrink raw approval toward a neutral prior with 30 pseudo-observations --- the same empirical-Bayes idea Efron and Morris famously applied to baseball --- and we order the trust board by Wilson lower bounds. A player must *demonstrate* approval, not merely assert it.

Weights are frozen per gameweek and published in the UI. No post-hoc tuning. Identical inputs always produce identical XIs: deterministic tie-breaks are a product requirement, not an implementation detail.

## Integrity is a design constraint, not a policy page

- Evidence comes only from an audited allowlist (currently exactly ten Tier-1 sources), gated and sanitized at ingest. The same allowlisted posts feed the sentiment component once the ingestion workstream unblocks --- until then, the platform says so plainly instead of improvising.
- When no allowlisted evidence exists, we fall back to match ratings. A missing signal is displayed as missing --- never imputed, never invented.
- Consensus-critical modules (vote store, day-one state, weekly lock, player ballot) are red-lined: frozen from modification during optimization workstreams.

## What an LLM actually did here

This layer was designed and implemented with substantial assistance from GLM-5.3-Flash (Z.ai) under continuous human direction. What worked: translating "pick the best XI under formation rules" into a correct ILP on the first pass; pragmatic tooling choices (a pure-JavaScript solver, millisecond solves at EPL scale); statistical hygiene by default; and explainability designed in from day one. What required humans: every product decision (weights, thresholds, priors), continuous code review, and --- most importantly --- an integrity policy the model had to obey. When live web tooling was unavailable, the evidence-ingestion workstream was reported as *blocked*, not silently fabricated. That is the bar: an AI collaborator must be able to say "I can't" instead of inventing data.

We report all of this --- including the limitations --- honestly in the white paper, because crowd-facing products live or die on trust.

## Read the paper

The full white paper (ILP formulation, shrinkage math, solver determinism, the LLM case report, and a deliberately verifiable reference list) lives in the repository under `whitepaper/`.

FanPulse --- where the crowd is heard, and the math is visible.

Project lead: Ayad Mutafi.

#FootballAnalytics #OperationsResearch #IntegerProgramming #SportsTech #LLM #SoftwareEngineering
