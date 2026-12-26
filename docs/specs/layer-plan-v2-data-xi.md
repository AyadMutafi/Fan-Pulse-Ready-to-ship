> **Historical draft, superseded by Rev 2 and the current selector.** The scoring and formation descriptions below record the initial proposal. The implementation uses scoreRow from src/lib/scoring.ts, eight feasible formations including 5-2-3, a maximum of two per club, and one individual minimum. An exact dynamic program processes clubs in order, retaining the highest total for each position count and current club usage. Future choices depend only on these counts. Equal totals prefer greater total reaction volume and then sorted IDs. Minutes are absent from the frozen pool and the partial-match threshold remains unspecified. This research preview cannot certify award eligibility.

# Layer Plan v2 — Data XI (ILP) and Explanation Panel

**Status:** Task 2 deliverable — the 3-layer plan reviewed and updated against the OR research brief (`docs/research/or-team-selection-brief.md`). Approved direction from the CEO retained; refinements below are consequences of the research, not scope changes.

---

## What changed from plan v1 (and why)

| # | v1 | v2 | Reason |
| --- | --- | --- | --- |
| 1 | Composite = 0.5 rating + 0.3 shrunk fan vote + 0.2 evidence sentiment as three separate recomputations | Effective weights preserved: `0.5 · rating + 0.5 · shrunk community`, renormalized when rating missing, coverage flagged | The frozen lock payload merges fan ballots and verified posts inside the shrunk signal (k=5 EB shrinkage, `day-one.ts::calculate`). Recomputing votes post-freeze would fork the scoring path and break the integrity boundary. 0.3 + 0.2 = 0.5 community — identical effective weighting, zero double counting. |
| 2 | "ILP selector" with external JS solver assumed | Default path solves the ILP **exactly in closed form** (7-formation enumeration over prefix-optimal per-position lists); bounded B&B only when the optional club cap is enabled; greedy fallback labeled | Research brief §2: additive objective + cardinality constraints ⇒ prefix optimality. Simplest tool that guarantees optimality; zero new dependencies on the Render free tier. |
| 3 | Solver undefined for feasibility failures | Three-level provenance: `exact` / `bounded` / `heuristic`, surfaced in the API and UI | Explainability precedents (brief §5): users must see which guarantee produced the board. |
| 4 | Tie-breaks unspecified | Lexicographic chain: score → verified evidence count → audited reaction count → stable ID | Determinism contract: identical lock payloads produce byte-identical boards across replicas. |
| 5 | Explanation panel sketch | Concrete sections: constraint log, formation sensitivity table, swap margins, near-misses, fragility, provenance, published weights | OR explainability toolkit adapted (brief §5). |
| 6 | Layer 1 "dual Top-5 boards" ambiguous after PR-B merged | Dual boards = **Fans' Choice Top 5** (existing, untouched) + independent **Match ratings Top 5** (new, additive section) fed by `matchRatingRowsForWeek` | The suspended branch `feat/dual-epl-top5-boards` (PR-B, living layer) is already merged into `feat/cto-audit-fixes`; the remaining Layer-1 scope is the second, independently-labeled board. |

---

## Layer 1 — Dual Top-5 boards (resume)

- **Board A — Fans' Choice EPL Top 5.** Existing week/season boards, pilot leaders, rating-only fallback rows. **Untouched.**
- **Board B — Match ratings · Top 5 (independent).** New additive section in the Matchday sidebar: `matchRatingRowsForWeek(week)` top 5, labeled "Match rating only, no fan sentiment", each row linking the real rated match. Runs for every matchweek with tracked appearances, independently of Board A's state.

## Layer 2 — Data XI (ILP selector, beta)

- **Input:** the frozen `WeeklyLock` payload's evidence-gated pool (or the read-only `buildProvisional` pool before the Day+1 freeze). No recompute of votes, no writes.
- **Score:** `s = 0.5·epl + 0.5·smoothed` (renormalized to `s = smoothed` when no official rating), on the 0–100 scale, rounded to hundredths for stability.
- **Selector:** exact 7-formation enumeration (default), node-bounded B&B for optional club caps, deterministic greedy fallback; lexicographic tie-breaks as above; direction-aware (best maximizes, flop minimizes).
- **API:** `GET /api/epl/data-xi?matchweek=N|latest=1&side=best|flop` — mirrors `/api/epl/totw` conventions (rate limit, `Cache-Control: s-maxage=60`, 503 on failure). Returns board + explanation + provenance + coverage.
- **UI:** `DataXiPanel` on Matchday below the weekly preview, beta-labeled, Best/Flop toggle, full explanation disclosure. **Tier 1 boards untouched.**

## Layer 3 — "How this XI was picked" panel

Sections shipped in v2: formation sensitivity table (7 rows), swap margins per starter, near-miss candidates per position, fragility flags, constraint log (counts, pool sizes, club counts), provenance method, published weights and renormalization rule, beta disclaimer.

---

## Red-line compliance

| Red-line file | Data XI usage |
| --- | --- |
| `src/lib/vote-store.ts` | Not imported. Lock/provisional reads go through the existing `week-lock.ts` public functions. |
| `src/lib/day-one.ts` | Type-only import of `PoolRow`. No writes, no modification. |
| `src/lib/week-lock.ts` | `readLock` / `buildProvisional` consumed as-is. No writes. |
| `src/lib/player-ballot.ts` | Not imported. |

## Rollout and rollback

- Additive only: new `src/lib/or/*`, one API route, one component, two small Matchday insertions. No schema, env, or dependency changes.
- Beta-labeled everywhere; the board is always visually distinct from the Fan XI.
- Rollback = revert the branch; no data migration exists.
- Verification: API contract checks on locked and provisional matchweeks, determinism (identical payload → identical board), infeasible-pool handling, mobile/desktop layout.
