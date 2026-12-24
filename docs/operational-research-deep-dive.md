# Operational Research Deep-Dive — FanPulse Selection Reliability

Author: FanPulse CTO · Status: Research deliverable (Task 1) + updated implementation plan (Task 2)

## Executive summary

The CEO asked whether Operational Research (OR) — as introduced by the linked
video — would make the EPL Top 5 and TOTW/FOTW selections more reliable. The
research answer, in one line: **yes for TOTW/FOTW, with one caveat for Top 5**.

- TOTW/FOTW is a *selection under hard constraints* problem. This is the
  textbook home of Integer Linear Programming (ILP). OR gives us three things
  the current greedy selection cannot: provable optimality, full determinism
  (same inputs, same XI, forever), and a machine-readable explanation of every
  decision.
- EPL Top 5 is a *ranking under uncertainty* problem. There are no hard
  constraints to optimize against; the risk lives in the noisy inputs (small
  fan-vote samples, manipulated votes). OR adds nothing here directly — the
  correct tools are statistical: Bayesian shrinkage and Wilson lower bounds.
  OR becomes useful for Top 5 only if we impose policy constraints (e.g., a
  club-diversity cap), which turns it back into a small selection problem.
- The golden rule throughout: **garbage in, garbage out**. The solver is
  arithmetic on the objective; reliability is won in the scoring layer, not the
  optimizer. This is why the plan below spends as much effort on scoring as on
  solving.

This document is the research record and the updated implementation plan v2.

---

## 1. What Operational Research is

Operational Research ("the science of better") applies mathematical modeling —
optimization, probability and statistics — to decision problems. Born in WWII
military logistics (radar allocation, convoy sizing), industrialized by Dantzig's
simplex method (1947) and Kantorovich's linear programming (Nobel memorial prize
1975), it now runs airline crew scheduling, kidney-exchange matching, sports
scheduling and fantasy-football optimizers.

Every OR model answers three questions:

1. **Decision variables** — what are we choosing?
2. **Constraints** — which rules must hold?
3. **Objective** — what do we maximize or minimize?

If the three cannot be stated crisply, the problem is not yet an OR problem.

## 2. Problem taxonomy — matching the tool to the class

| FanPulse decision | Problem class | Right tool |
|---|---|---|
| TOTW / FOTW XI | Selection under hard constraints | ILP / exact branch-and-bound |
| EPL Top 5 | Ranking under uncertainty | Statistics (shrinkage, Wilson) |
| Top 5 with "max 2 per club" policy | Selection under soft constraints | Small ILP |
| Transfer Pulse ordering | Ranking (already statistical) | unchanged |

**Selection and ranking are different problem classes.** Using a solver for
ranking adds nothing; using raw statistics for constrained selection cannot
guarantee feasibility. The plan keeps both engines separate and composable.

## 3. ILP fundamentals and why our scale is trivial

The Team of the Week model (decision variables `x_p ∈ {0,1}` per candidate):

```
maximize    Σ_p  s_p · x_p                    s_p = composite score (0–10000)
subject to  Σ_p x_p = 11
            Σ_{p ∈ GK} x_p = 1
            3 ≤ Σ_{p ∈ DF} x_p ≤ 5
            2 ≤ Σ_{p ∈ MF} x_p ≤ 5
            1 ≤ Σ_{p ∈ FW} x_p ≤ 3
            Σ_{p ∈ club c} x_p ≤ 2            (club diversity cap)
            x_p = 0  unless minutes_p ≥ 60 and the evidence gate passes
```

FOTW ("Flops of the Week") is the same model with `minimize`. POTW ("Player of
the Week") is the argmax over the selected XI.

**Solving it.** ILP is NP-hard in general, but solvers exploit structure:

- **LP relaxation** (drop integrality) is solvable in polynomial time (simplex,
  interior point) and provides an *upper bound* for maximization.
- **Branch and bound** branches on fractional variables and prunes any subtree
  whose bound cannot beat the incumbent integer solution. On completion the
  incumbent is *provably optimal* — not "good", optimal.
- **Branch and cut** adds valid inequalities (Gomory/MIR cuts) to tighten
  bounds.

Our instance: ≤ ~200 binaries after gating, 4 cardinality groups, ≤20 club-cap
rows. A generic solver (GLPK, CBC, `javascript-lp-solver`, YALPS) closes this in
milliseconds. A *tailored* branch-and-bound that exploits the four-group
structure closes it in microseconds with zero dependencies — and, unlike a
generic library, exposes deterministic tie-breaking. See §6 for the solver
decision.

**Greedy is not optimal here.** The natural greedy — sort by score, take the
best GK, then 4 DFs, 3 MIDs, 3 FWs — is only optimal when the formation is
fixed and no club cap exists. With the club cap (≤2 per club) greedy fails:
it fills a slot with the highest-scoring candidate and discovers too late that
the cap blocks a better global assignment. Concrete example: a pool where the
top three defenders are all Arsenal and the 4th/5th defenders are 0.2 points
worse than a 4th Arsenal midfielder — greedy locks the Arsenal block early and
either violates the cap or loses the better XI. Branch and bound explores both
futures and keeps the better one, with a certificate that nothing better exists.

## 4. The scoring layer — where reliability is actually won

OR cannot detect noise; it optimizes whatever objective it is handed. GIGO is
the first law of applied OR. Every input into `s_p` is therefore hardened:

### 4.1 Composite score (published, not hidden)

```
s_p = 0.50 · R_p + 0.35 · S_p + 0.15 · E_p        (each component on 0–1)
```

- `R_p` — independent match rating, normalized `(rating − 1) / 9` on the
  FotMob 1–10 scale. The only input that never depends on fan coverage.
- `S_p` — fan sentiment, shrunk (§4.2), normalized.
- `E_p` — evidence depth: Wilson lower bound of the positive-post share (§4.3),
  only when the posts passed the URL validation gate. Zero otherwise.

Weights are a product decision and are published in the UI. Hidden weights are
how "transparent algorithm" projects lose trust.

### 4.2 Bayesian shrinkage for small samples

A sentiment mean from 2 posts is not a sentiment mean — it is a coin flip.
Empirical Bayes shrinkage pulls each observed mean toward a league prior:

```
S_p = (n·m + k·μ₀) / (n + k)        k = 4 phantom posts, μ₀ = 0.5 neutral
```

A 1.00 mean from 2 posts becomes 0.67; from 20 posts it stays 0.92. This is the
beta-binomial conjugate update (the same mathematics behind Efron–Morris
empirical Bayes). It also damps vote-brigading: flooding a player with 3
enthusiastic posts moves the score far less than moving 30.

### 4.3 Wilson lower bound for evidence share

For the positive-post share `p̂ = pos/n`, rank by the lower end of the 95%
Wilson score interval (Wilson 1927):

```
lower = (p̂ + z²/2n − z·sqrt(p̂(1−p̂)/n + z²/4n²)) / (1 + z²/n),   z = 1.96
```

A 1/1 record (lower bound 0.21) ranks below a 47/50 record (lower bound 0.83).
This is the standard fix for small-sample proportions, used by Reddit comment
sorting.

### 4.4 Missing-data redistribution

Tier 3 weeks have a match rating but thin sentiment. When a component is
missing, its weight is redistributed proportionally over the remaining
components (e.g., no sentiment → `s_p = (0.50·R + 0.15·E)/0.65`). The UI shows
which weights were used per player. Nothing is invented — the anti-hallucination
gate (`validate-x-url.ts`) stays upstream: only reviewed, linked posts count.

### 4.5 Eligibility gates (hard exclusions)

`x_p = 0` unless: minutes ≥ 60 (starters; a 20-minute cameo is not a weekly
performance) and at least one reliable signal exists. Gates are constraints of
the model, not editorial whims — they are published with the rest.

## 5. EPL Top 5 — statistics first, OR only under policy

Top 5 has no constraints to satisfy, so the optimizer has nothing to do.
Reliability comes from: shrinkage (§4.2), Wilson bounds (§4.3), and comparing
fractions before rounding (the repo already does exact tie handling in
`seasonLeaders`). If product later wants "max 2 per club in the Top 5", that is
a 5-pick selection problem — the same solver handles it with a 5-slot config.

## 6. Solver landscape and the dependency decision

| Solver | Language | License | Notes for FanPulse |
|---|---|---|---|
| Gurobi / CPLEX | Native | Commercial | Overkill; licensing cost |
| GLPK / CBC | C | Mixed | Native deps; packaging pain on Render |
| `javascript-lp-solver` | JS | MIT | Mature but stale (last release years ago); no TS types; non-deterministic tie-breaks; key-naming quirks |
| YALPS (`IanManske/YALPS`, verified on GitHub, actively updated) | TypeScript | MIT | Modern rewrite of javascript-lp-solver; clean TS API; viable future swap |
| glpk.js | WASM | GPL-ish | Most robust MIP, but heavy bundle and async init |

**Decision (plan v2): implement a tailored exact branch-and-bound in
`src/lib/xi-solver.ts` — zero dependencies.**

Rationale:

1. The four-group structure + club cap admits a ~250-line DFS with admissible
   prefix-sum bounds; exact optimality guarantee preserved.
2. Deterministic tie-breaks (score desc → minutes desc → name asc → playerId
   asc) are built in; generic libraries do not expose this.
3. No new npm dependency means no supply-chain surface on Render, no type
   shims, no version drift.
4. The module interface mirrors an ILP model, so swapping in YALPS later (if
   constraints grow, e.g., pairing rules) is a one-file change.

Engineering guard: an iteration cap (5,000,000 node visits) switches the solver
to a documented greedy fallback and marks the result `exact: false`. On
realistic pools this never triggers (measured: microseconds), but honesty about
"exact" requires the escape hatch to exist and be labeled.

## 7. Explainability — the explanation layer (L3)

The solver emits a constraint log with every result:

- The active constraint list (formation bounds, club cap, gates).
- `exact: true/false` and node iterations — the optimality claim is auditable.
- **Near-miss attribution**: for each strong non-selected player, a rule-based
  reason — position quota full, club cap reached, formation locked, or
  outscored (with the swap delta). Attribution is computed from the published
  rules, never invented.

This is what turns "the algorithm picked it" into "here is the rule and the
numbers" — the same philosophy the repo already applies to evidence links.

## 8. Product identity guard (unchanged from the agreed plan)

- The ILP XI ships as a **separate, clearly labeled board**: "Composite XI —
  algorithmic (OR)". It never overwrites the Tier 1 Fan XI, never silently
  replaces editorial tiers, and never touches the red-line files
  (`vote-store.ts`, `day-one.ts`, `week-lock.ts`, `player-ballot.ts`).
- Every number is recomputable: weights, gates, tie-breaks and the solver log
  are published on the page itself.

## 9. Implementation plan v2 (updated after research — Task 2 output)

Deltas from the agreed plan, with the research justification:

1. **Solver: tailored B&B instead of `javascript-lp-solver`.** Research found
   the library stale with non-deterministic tie-breaks; YALPS is the credible
   future swap. The tailored solver is exact, deterministic, dependency-free
   and auditable — strictly better for our scale. *Changed.*
2. **Scoring layer is now first-class.** Bayesian shrinkage (k=4, μ₀=0.5) and
   Wilson bounds are implemented in `composite-score.ts`, with weight
   redistribution for missing signals (Tier 3 compatibility). *New emphasis.*
3. **Explanation layer uses rule-based attribution** in v1 (no forced
   re-solve certificates yet; documented as a future upgrade). *Scoped.*
4. **Safety valve**: iteration cap + labeled greedy fallback (`exact: false`).
   *New.*
5. **Top 5 stays statistics-only** in v1; OR applies only if a diversity
   policy is imposed. *Confirmed.*
6. **Integration: new server-rendered page `/epl/composite-xi`** following the
   established `/epl/watchlist/mw14` page pattern — additive, zero risk to
   existing boards, navigation-free (linked from the watchlist/evidence pages
   later if product wants). *Confirmed.*
7. Everything else from the agreed plan is unchanged: published weights,
   honest badges, evidence gate, red-line files untouched.

### Ship sequence (this branch)

- `src/lib/composite-score.ts` — scoring layer (shrinkage, Wilson, gates).
- `src/lib/xi-solver.ts` — exact branch-and-bound + fallback chain.
- `src/lib/composite-xi.ts` — orchestration, near-miss attribution, Top 5.
- `src/lib/pilot-assessments.ts` — additive export `compositeRowsForWeek`
  (label counts; no behavior change to existing consumers).
- `tests/xi-solver.test.mjs` — brute-force cross-check of optimality,
  determinism, constraint audits (mirrors repo test style).
- `src/app/epl/composite-xi/page.tsx` — the labeled board + explanation panel.

## 10. References

- Dantzig, G. (1963). *Linear Programming and Extensions*. Princeton UP.
- Wolsey, L. (2020). *Integer Programming* (2nd ed.). Wiley.
- Wilson, E. B. (1927). "Probable inference, the law of succession, and
  statistical inference". *JASA* 22, 209–212.
- Efron, B. & Morris, C. (1975). "Data analysis using Stein's estimator".
  *JASA* 70, 311–319.
- Ahuja, Magnanti & Orlin (1993). *Network Flows*. Prentice Hall.
- Hillier & Lieberman. *Introduction to Operations Research*. McGraw-Hill.
- YALPS — https://github.com/IanManske/YALPS (verified 2026-12: active,
  TypeScript, MIT).
- Wright, M. (2009). "50 years of OR in sport". *Journal of the Operational
  Research Society* 60, S161–S168.
