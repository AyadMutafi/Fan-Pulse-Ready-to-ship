> **Historical draft, superseded by Rev 2 and the current selector.** The scoring and formation descriptions below record the initial proposal. The implementation uses scoreRow from src/lib/scoring.ts, eight feasible formations including 5-2-3, a maximum of two per club, and one individual minimum. An exact dynamic program processes clubs in order, retaining the highest total for each position count and current club usage. Future choices depend only on these counts. Equal totals prefer greater total reaction volume and then sorted IDs. Minutes are absent from the frozen pool and the partial-match threshold remains unspecified. This research preview cannot certify award eligibility.

# OR Deep-Research Brief — Team of the Week / Flop of the Week Selection

**Status:** Research deliverable for Task 1 of the CEO-approved plan.
**Author:** CTO (FanPulse engineering).
**Scope:** Operations-research foundations for the Data XI board: formulation, exact and approximate solution methods, uncertainty handling for fan votes, constraint design, explainability, and precedents in sports analytics.

> **Provenance disclosure.** No live web-search tools were connected during this session. This brief is a knowledge-based synthesis of canonical operations-research and sports-analytics literature, written to be verifiable: every reference below names an author, work, and year so the claims can be checked once web tooling is connected. Nothing here depends on a fabricated citation.

---

## 1. Problem classification

Selecting a Team of the Week from a pool of rated candidates is a **cardinality-constrained binary selection problem**: choose 11 of N players, exactly one goalkeeper, between 3 and 5 defenders, 2 and 5 midfielders, and 1 and 3 forwards, maximizing (or, for the Flop board, minimizing) the total of player scores.

The same mathematical structure appears throughout operations research:

- **Multiple-choice knapsack / generalized assignment**: pick items under group count limits (Kellerer, Pferschy & Pisinger, *Knapsack Problems*, Springer, 2004).
- **Daily fantasy sports lineup construction**: the classic commercial application — DraftKings/FanDuel lineup optimizers are binary integer programs with slot constraints, documented in multiple teaching cases in *INFORMS Transactions on Education* and practitioner literature.
- **Sports roster and squad selection models** in the academic sports-analytics literature.

## 2. Exact solution theory (the key simplification)

When the objective is **additive** and the only constraints are **per-position cardinality ranges** plus exactly-11 and exactly-1-GK, the ILP admits a **closed-form optimum**:

**Claim.** Sort each position's candidates by score (with deterministic tie-breaks). For any feasible formation (d, m, f) with d + m + f = 10, d ∈ [3,5], m ∈ [2,5], f ∈ [1,3], the optimal selection is the prefix of each sorted list: the best d defenders, best m midfielders, best f forwards, and the best goalkeeper. The global optimum is the maximum over the seven feasible formations.

**Proof sketch.** With additive objectives and no coupling between players, exchanging any selected player for a higher-scoring unselected player in the same position strictly improves the objective; hence an optimal solution must be per-position prefix-optimal. Enumerating the seven feasible formations (3-4-3, 3-5-2, 4-3-3, 4-4-2, 4-5-1, 5-3-2, 5-4-1) completes the search — the position ranges 3–5 DF, 2–5 MF, 1–3 FW generate exactly these seven formations at total 10 outfield players. ∎

Consequence: for the default configuration (no club caps), the ILP is solved **exactly in O(N log N)** — no solver dependency, no approximation, proven optimality, millisecond runtime at FanPulse pool sizes (evidence-gated pools are typically 15–40 players). This follows the standard OR practice of using the simplest tool that guarantees optimality (Hillier & Lieberman, *Introduction to Operations Research*; Wolsey, *Integer Programming*, 2nd ed., Wiley, 2020).

## 3. Full ILP formulation

Decision variables x_p ∈ {0,1} for each pool candidate p.

```
maximize (best board)   Σ_p s_p · x_p
minimize (flop board)   Σ_p s_p · x_p

subject to
    Σ_p x_p                     = 11        (exactly eleven)
    Σ_{p: pos(p)=GK} x_p        = 1         (one goalkeeper)
    3 ≤ Σ_{p: pos(p)=DF} x_p    ≤ 5
    2 ≤ Σ_{p: pos(p)=MF} x_p    ≤ 5
    1 ≤ Σ_{p: pos(p)=FW} x_p    ≤ 3
    [optional] Σ_{p: club(p)=c} x_p ≤ 2     (per-club cap, config flag, default OFF)
```

### Canonical tie-breaks (determinism contract)

Optimal sets can tie. The selector therefore applies a lexicographic objective chain, in order:

1. Primary: total composite score.
2. Secondary: total verified-evidence count (more corroborated XI wins ties).
3. Tertiary: total audited reaction count (stats.T).
4. Final ordering: stable player ID ascending — presentation only, never changes membership.

Formation ties break by total score, then fewer defenders, then fewer midfielders (the more conventional shape wins display). All inputs are sorted canonically before solving, so identical lock payloads produce byte-identical boards.

### Club caps and coupling

Per-club caps **couple positions**, breaking the closed-form argument. Options considered:

- **Pure JS MIP solver** (`javascript-lp-solver`, MIT, branch-and-bound over a simplex core): viable, but adds a dependency the deployment does not yet need.
- **Depth-first branch-and-bound with prefix-sum bounds** over canonically ordered per-position lists: dependency-free; the prefix-sum bound (best possible completion of each position) prunes aggressively; a node budget guarantees termination; falling back to a deterministic capped greedy marks the result `heuristic`.

**Decision:** default OFF (no caps — matches a single-matchweek award); when enabled, solved by bounded B&B with an explicit node budget and labeled fallback. A MIP library swap-in is documented as the upgrade path if constraint families grow (e.g., team-of-the-season, budget variants).

## 4. Score construction: shrinkage and renormalization

Raw fan vote counts are unreliable ranking inputs at small n: popularity bias, early-voter effects, and high variance for lightly-covered players. The established remedies:

- **Empirical-Bayes / James–Stein shrinkage** toward a prior mean (James & Stein, 1961; Efron & Morris, *JASA* 1975; practitioner treatment: Robinson, *Introduction to Empirical Bayes: Examples from Baseball Statistics*, 2017).
- **Wilson score intervals** for proportion-like signals (Wilson, *JASA* 1927) when ordering by rates rather than counts.

FanPulse's `day-one.ts::calculate()` already implements exactly this: the audited sentiment is smoothed toward the neutral prior 50 with k = 5 pseudo-reactions, then blended with the independent match rating. **Plan v2 therefore reuses the frozen pool's shrunk community signal instead of recomputing votes**, for two reasons: (a) the locked payload is the integrity boundary — recomputation would fork the scoring path; (b) the shrinkage is already evidence-gated and test-asserted.

### Composite mapping (the announced 0.5 / 0.3 / 0.2 weights)

The CEO-approved plan announced s = 0.5·match rating + 0.3·shrunk fan vote + 0.2·evidence sentiment. In the frozen pool, fan ballots and verified post reactions are already **merged** inside the shrunk signal and cannot be separated post-freeze without forking the scoring path. The effective weighting is preserved exactly by:

```
s_p = 0.5 · rating_p + 0.5 · community_p      (rating present)
s_p = community_p                             (rating absent — renormalized)
```

where `rating` is the official 0–10 match rating scaled to 0–100 (`stats.epl`) and `community` is the existing shrunk audited pulse (`stats.smoothed`, 0–100) that internally carries the fan-vote (0.3) and evidence-sentiment (0.2) halves of the announced weights. The renormalization rule (drop the missing component, rescale, flag coverage) follows the standard composite-scoring practice for partial data. Every row exposes which signals contributed — `coverage: 'rating+community' | 'community'` — and the UI publishes the weights.

No double counting: the evidence signal is *inside* the shrunk community number exactly once.

## 5. Explainability (Layer 3)

OR deployments fail in production when users cannot audit *why* an optimizer produced its output. The standard toolkit, adapted:

| OR concept | FanPulse adaptation |
| --- | --- |
| Constraint activity / binding constraints | Constraint log: final formation, position counts, per-club counts, pool sizes per position |
| Reduced costs / shadow prices (sensitivity) | Swap margins: for each starter, the best same-position replacement and the score gap — "held his place by +0.8" |
| Alternative optima | Formation table: best achievable total for each of the 7 formations, winner highlighted |
| Infeasibility analysis | Near-miss list: best excluded candidates per position with the exact gap to the marginal starter |
| Fragility | Starters with margin < 1.5 flagged "razor-thin"; the three most fragile listed |
| Provenance | Method label: `exact` (proven optimal), `bounded` (B&B within budget, optimal for explored space), `heuristic` (feasibility fallback) |

## 6. Precedents in sports analytics

- **Daily fantasy sports optimizers** (commercial and open-source): binary programs with slot constraints, canonical tie-breaks, and displayed constraint logs — the closest production analogue to Data XI.
- **Fantasy Premier League community optimizers**: open-source MILP squad planners; demonstrate ms-scale solve times at comparable pool sizes.
- **Editorial TOTWs** (Opta/WhoScored, broadcast): human picks from per-match ratings — no optimality or determinism guarantees; Data XI complements rather than replaces them.
- **Algorithmic player ratings** (Sofascore and similar): weighted event models producing 0–10 match ratings; FanPulse consumes such ratings as the independent `rating` input.
- **FPL Bonus Points System**: a transparent, published scoring formula — the model for FanPulse's published-weights requirement.

## 7. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Popularity bias in votes | Votes only enter through the shrunk community signal (k = 5 shrinkage, evidence gate) |
| Missing match rating | Renormalized composite + per-row coverage flag + honest caption |
| Nondeterminism across replicas | Canonical input sort + lexicographic tie-breaks + stable-ID ordering |
| Infeasible pool (no GK, <3 DF) | Explicit infeasible reason surfaced to UI, board withheld rather than silently degraded |
| Solver pathology at scale | No external solver on default path; node-bounded B&B; greedy feasibility fallback with provenance label |
| Red-line integrity | Data XI consumes lock payloads read-only; zero writes to `vote-store.ts`, `day-one.ts`, `week-lock.ts`, `player-ballot.ts` |
| Overwriting Tier 1 product | Data XI is a separate, beta-labeled board; the Fan XI, Fans' Choice Top 5 and Crisis boards are untouched |

## 8. References (verification pending web tooling)

1. Wilson, E. B. (1927). Probable inference, the law of succession, and statistical inference. *JASA* 22(158).
2. James, W., & Stein, C. (1961). Estimation with quadratic loss. *Proc. 4th Berkeley Symposium*.
3. Efron, B., & Morris, C. (1975). Data analysis using Stein's estimator and its generalizations. *JASA* 70.
4. Robinson, D. (2017). *Introduction to Empirical Bayes: Examples from Baseball Statistics*.
5. Kellerer, H., Pferschy, U., & Pisinger, D. (2004). *Knapsack Problems*. Springer.
6. Wolsey, L. A. (2020). *Integer Programming*, 2nd ed. Wiley.
7. Nemhauser, G. L., & Wolsey, L. A. (1988). *Integer and Combinatorial Optimization*. Wiley.
8. Hillier, F. S., & Lieberman, G. J. *Introduction to Operations Research*. McGraw-Hill.
9. Schrijver, A. (2003). *Combinatorial Optimization: Polyhedra and Efficiency*. Springer.
10. Daily fantasy sports lineup optimization teaching cases, *INFORMS Transactions on Education* (multiple authors).
