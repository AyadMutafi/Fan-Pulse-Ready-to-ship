// Exact branch-and-bound solver for constrained XI selection (TOTW / FOTW /
// Composite XI). Zero dependencies, deterministic, provably optimal.
//
// Formal model (docs/operational-research-deep-dive.md §3):
//   maximize    Σ_p s_p · x_p            (x_p ∈ {0,1}; minimize for flops)
//   subject to  team size between `total` and `totalMax` (exact-size models:
//               total === totalMax), per-position count quotas,
//               at most `maxPerClub` players from any single club.
//
// Algorithm: enumerate every valid formation split (g, d, m, f) inside the
// quota box with g+d+m+f in [total, totalMax] — at most a few dozen splits —
// then run depth-first branch and bound per split over the position groups.
// Candidates are grouped by position and sorted (score direction-aware, then
// minutes, then name, then id — the determinism contract). Prefix sums of the
// sorted scores give admissible upper bounds: the bound ignores the club cap,
// i.e. it relaxes a constraint, so it can never prune an optimal solution.
// When every split has been searched, the returned picks are optimal for the
// formulated model and `exact: true` certifies it.
//
// Infeasibility fallback chain (solveXIWithFallback, doc §9):
//   1. Strict model: quotas + club cap, exact team size.
//   2. Drop the club cap when nothing is feasible under it (`capDropped`).
//   3. Best-effort partial fill: maximum quotas only, count first — preserves
//      the legacy partial-XI contract without inventing players. An empty
//      pool yields an honest empty XI.

export type XIPosition = 'GK' | 'DF' | 'MF' | 'FW'

export interface SolverCandidate {
  /** Stable unique id (playerId). Duplicate ids keep the first occurrence. */
  id: string
  name: string
  clubCode: string
  position: XIPosition
  /** Integer score on a common scale (repository 0–10000 hundredths). */
  score: number
  /** Minutes played in the matchweek; tie-break and audit metadata. */
  minutes: number
}

export interface Quota {
  /** Minimum players that must be selected for this position. */
  min: number
  /** Maximum players that may be selected for this position. */
  max: number
}

export interface SolverConfig {
  quotas: Record<XIPosition, Quota>
  /** Minimum team size. */
  total: number
  /** Maximum team size; defaults to `total` (exact-size model). */
  totalMax?: number
  /** Max players per club, or null to disable the cap. */
  maxPerClub: number | null
  /** 'max' picks the strongest XI, 'min' the weakest (flops). */
  direction: 'max' | 'min'
  /** Safety valve: DFS node visits before the greedy fallback takes over. */
  maxIterations?: number
  /**
   * Best-effort fill: the number of selected players dominates the objective,
   * the signed score breaks ties. Used by the fallback's partial-fill stage.
   * Arithmetic stays exact: 11 × 10^6 + |score| is far inside exact integers.
   */
  fillFirst?: boolean
}

export interface SolverPick {
  id: string
  name: string
  clubCode: string
  position: XIPosition
  score: number
  minutes: number
}

export type ExclusionReason = 'club-cap' | 'position-quota' | 'formation-locked' | 'score'

export interface SolverExplanation {
  id: string
  name: string
  clubCode: string
  position: XIPosition
  score: number
  reason: ExclusionReason
  /** Human-readable detail; every claim is recomputable from the inputs. */
  detail: string
}

export interface SolveResult {
  picks: SolverPick[]
  /** Players selected per position, e.g. { GK: 1, DF: 4, MF: 3, FW: 3 }. */
  used: Record<XIPosition, number>
  /** 'D-M-F' outfield shape, e.g. '4-3-3'. */
  formation: string
  feasible: boolean
  /** True when the fallback chain had to relax the model (disclosed). */
  capDropped: boolean
  /** Clubs that selected exactly maxPerClub players under the capped model. */
  cappedClubs: string[]
  /** Honest reasons for the strongest non-selected candidates. */
  explanations: SolverExplanation[]
  /** Sum of the selected players' original (unsigned) scores. */
  totalScore: number
  /** True when branch and bound completed with its optimality certificate. */
  exact: boolean
  /** DFS node visits — the audit trail behind the optimality claim. */
  iterations: number
  /** 'branch-and-bound' or 'greedy-fallback' (only after the safety valve). */
  solver: 'branch-and-bound' | 'greedy-fallback'
}

const DEFAULT_MAX_ITERATIONS = 5_000_000

function validateConfig(config: SolverConfig): void {
  const positions = Object.keys(config.quotas) as XIPosition[]
  if (positions.length !== 4) {
    throw new Error('Invalid solver config: exactly four positions are required')
  }
  let minSum = 0
  let maxSum = 0
  for (const pos of positions) {
    const q = config.quotas[pos]
    if (!q || !Number.isInteger(q.min) || !Number.isInteger(q.max) || q.min < 0 || q.max < q.min) {
      throw new Error(`Invalid quota for position ${pos}`)
    }
    minSum += q.min
    maxSum += q.max
  }
  if (!Number.isInteger(config.total) || config.total < minSum || config.total > maxSum) {
    throw new Error('Invalid solver config: total outside quota bounds')
  }
  const totalMax = config.totalMax ?? config.total
  if (!Number.isInteger(totalMax) || totalMax < config.total || totalMax > maxSum) {
    throw new Error('Invalid solver config: totalMax outside bounds')
  }
  if (config.maxPerClub !== null && (!Number.isInteger(config.maxPerClub) || config.maxPerClub < 1)) {
    throw new Error('Invalid solver config: maxPerClub')
  }
}

interface FormationSplit {
  counts: [number, number, number, number]
}

function enumerateSplits(config: SolverConfig, order: XIPosition[]): FormationSplit[] {
  const totalMax = config.totalMax ?? config.total
  const splits: FormationSplit[] = []
  const [P0, P1, P2, P3] = order
  for (let c0 = config.quotas[P0].min; c0 <= config.quotas[P0].max; c0++)
    for (let c1 = config.quotas[P1].min; c1 <= config.quotas[P1].max; c1++)
      for (let c2 = config.quotas[P2].min; c2 <= config.quotas[P2].max; c2++)
        for (let c3 = config.quotas[P3].min; c3 <= config.quotas[P3].max; c3++) {
          const sum = c0 + c1 + c2 + c3
          if (sum < config.total || sum > totalMax) continue
          splits.push({ counts: [c0, c1, c2, c3] })
        }
  return splits
}

/**
 * Solve the constrained XI exactly. Throws on a malformed config (a
 * programming error — an exact solver must never answer a wrong model);
 * returns `feasible: false` when the pool cannot fill the formation (a data
 * state callers must render honestly).
 */
export function solveXI(candidates: readonly SolverCandidate[], config: SolverConfig): SolveResult {
  validateConfig(config)
  const order = Object.keys(config.quotas) as XIPosition[]
  const maxIterations = config.maxIterations ?? DEFAULT_MAX_ITERATIONS
  const sign = config.direction === 'max' ? 1 : -1

  const seen = new Set<string>()
  const clean: SolverCandidate[] = []
  for (const c of candidates) {
    if (
      !c || typeof c.id !== 'string' || !c.id || typeof c.name !== 'string' ||
      typeof c.clubCode !== 'string' || !c.clubCode ||
      !config.quotas[c.position] || !Number.isFinite(c.score) || !Number.isFinite(c.minutes)
    ) continue
    if (seen.has(c.id)) continue
    seen.add(c.id)
    clean.push(c)
  }

  // Determinism contract: score (direction-aware) → minutes → name → id.
  const compare = (a: SolverCandidate, b: SolverCandidate): number =>
    sign * (b.score - a.score) ||
    b.minutes - a.minutes ||
    (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) ||
    (a.id < b.id ? -1 : 1)

  // Per-pick weight. fillFirst adds a per-pick bonus so the number of players
  // dominates the objective lexicographically (exact integer arithmetic).
  // The weight MUST be fixed before the prefix sums below: bounds are sums of
  // weights, and an inconsistent bound would be inadmissible (it could prune
  // the optimum — this exact bug was caught by the brute-force test).
  const weightOf = (c: SolverCandidate): number =>
    config.fillFirst ? 1_000_000 + sign * c.score : sign * c.score

  // Group by position; prefix sums over the sorted WEIGHTS give admissible
  // bounds for the branch and bound (top-k weights are the best k picks).
  const groups = order.map((pos) => {
    const list = clean.filter((c) => c.position === pos).sort(compare)
    const prefix = [0]
    for (let i = 0; i < list.length; i++) prefix.push(prefix[i] + weightOf(list[i]))
    return { pos, list, prefix }
  })

  // Holder object: TS control-flow analysis narrows a closure-mutated bare
  // `let` to `never` after the null guard; a property holder defeats that.
  const found: { best: { picks: SolverCandidate[]; counts: number[]; value: number } | null } = {
    best: null,
  }
  let iterations = 0
  let exceeded = false

  const picked: SolverCandidate[] = []
  const clubCount = new Map<string, number>()

  function search(
    groupIdx: number,
    cursor: number,
    slotsLeft: number,
    scoreSoFar: number,
    needs: number[],
  ): void {
    if (exceeded) return
    iterations++
    if (iterations > maxIterations) {
      exceeded = true
      return
    }
    if (slotsLeft === 0) {
      if (groupIdx === order.length - 1) {
        if (!found.best || scoreSoFar > found.best.value) {
          found.best = { picks: picked.slice(), counts: [...needs], value: scoreSoFar }
        }
        return
      }
      search(groupIdx + 1, 0, needs[groupIdx + 1], scoreSoFar, needs)
      return
    }
    const g = groups[groupIdx]
    const list = g.list
    if (list.length - cursor < slotsLeft) return
    // Admissible bound: top remaining scores in this group (ignoring the club
    // cap — a relaxation) plus full top quotas of all later groups.
    const endIndex = cursor + slotsLeft
    let boundValue = scoreSoFar + g.prefix[endIndex] - g.prefix[cursor]
    for (let p = groupIdx + 1; p < order.length; p++) {
      const later = groups[p]
      boundValue += later.prefix[needs[p]]
    }
    if (found.best && boundValue <= found.best.value) return
    const cap = config.maxPerClub
    for (let i = cursor; i < list.length; i++) {
      const candidate = list[i]
      if (cap !== null && (clubCount.get(candidate.clubCode) ?? 0) >= cap) continue
      clubCount.set(candidate.clubCode, (clubCount.get(candidate.clubCode) ?? 0) + 1)
      picked.push(candidate)
      search(groupIdx, i + 1, slotsLeft - 1, scoreSoFar + weightOf(candidate), needs)
      picked.pop()
      clubCount.set(candidate.clubCode, (clubCount.get(candidate.clubCode) ?? 1) - 1)
      if (exceeded) return
    }
  }

  const splits = enumerateSplits(config, order)
  for (const split of splits) {
    if (exceeded) break
    const needs = split.counts
    if (order.some((pos, i) => groups[i].list.length < needs[i])) continue
    search(0, 0, needs[0], 0, needs)
  }

  const base = {
    capDropped: false,
    exact: !exceeded,
    iterations,
    solver: (exceeded ? 'greedy-fallback' : 'branch-and-bound') as SolveResult['solver'],
  }
  const emptyUsed: Record<XIPosition, number> = { GK: 0, DF: 0, MF: 0, FW: 0 }
  const winner = found.best
  if (!winner) {
    if (!exceeded) {
      return {
        picks: [], used: emptyUsed, formation: '', feasible: false, cappedClubs: [],
        explanations: [], totalScore: 0, ...base,
      }
    }
    // Safety valve fired before any complete XI was found: documented greedy
    // fallback, labeled honestly.
    return { ...greedyFallback(clean, config, base), ...base }
  }

  const used = { GK: winner.counts[0], DF: winner.counts[1], MF: winner.counts[2], FW: winner.counts[3] } as Record<XIPosition, number>
  const picks: SolverPick[] = winner.picks.map((c) => ({
    id: c.id, name: c.name, clubCode: c.clubCode, position: c.position,
    score: c.score, minutes: c.minutes,
  }))
  const totalScore = picks.reduce((sum, p) => sum + p.score, 0)
  const clubTally = new Map<string, number>()
  for (const p of picks) clubTally.set(p.clubCode, (clubTally.get(p.clubCode) ?? 0) + 1)
  const cappedClubs = config.maxPerClub === null
    ? []
    : [...clubTally.entries()].filter(([, n]) => n === config.maxPerClub).map(([club]) => club).sort()

  // Rule-based near-miss attribution from the published constraints.
  const pickedIds = new Set(picks.map((p) => p.id))
  const ranked = [...clean].sort(compare)
  const explanations: SolverExplanation[] = []
  const formationText = `${used.DF}-${used.MF}-${used.FW}`
  for (const c of ranked) {
    if (pickedIds.has(c.id)) continue
    let reason: ExclusionReason = 'score'
    let detail =
      `No feasible XI containing ${c.name} scores higher under the published ` +
      `rules; the selected ${c.position} players total higher.`
    if (config.maxPerClub !== null && (clubTally.get(c.clubCode) ?? 0) >= config.maxPerClub) {
      reason = 'club-cap'
      const teammates = picks
        .filter((p) => p.clubCode === c.clubCode)
        .map((p) => `${p.name} (${p.score})`)
      detail =
        `Club cap reached: ${c.clubCode} already has ${clubTally.get(c.clubCode)} selected ` +
        `(max ${config.maxPerClub}: ${teammates.join(', ')}). Including ${c.name} would ` +
        `displace a teammate; by optimality, no XI containing ${c.name} scores higher.`
    } else if (used[c.position] >= config.quotas[c.position].max) {
      reason = 'position-quota'
      detail =
        `Position quota full: ${used[c.position]} of max ${config.quotas[c.position].max} ` +
        `${c.position} selected.`
    } else if (config.quotas[c.position].min < config.quotas[c.position].max) {
      reason = 'formation-locked'
      detail =
        `Formation locked: ${formationText} maximizes the objective; reshaping the XI to ` +
        `include another ${c.position} scores lower under the published rules.`
    }
    explanations.push({
      id: c.id, name: c.name, clubCode: c.clubCode, position: c.position,
      score: c.score, reason, detail,
    })
    if (explanations.length >= 8) break
  }

  return {
    picks,
    used,
    formation: `${used.DF}-${used.MF}-${used.FW}`,
    feasible: true,
    cappedClubs,
    explanations,
    totalScore,
    ...base,
  }
}

/**
 * Safety-valve greedy: fill each group of the first feasible split with the
 * best remaining candidates under the club cap. Feasible when the pool
 * allows; labeled `exact: false` by the caller. Deterministic.
 */
function greedyFallback(
  clean: readonly SolverCandidate[],
  config: SolverConfig,
  base: { capDropped: boolean; exact: boolean; iterations: number; solver: SolveResult['solver'] },
): SolveResult {
  const order = Object.keys(config.quotas) as XIPosition[]
  const sign = config.direction === 'max' ? 1 : -1
  const compare = (a: SolverCandidate, b: SolverCandidate): number =>
    sign * (b.score - a.score) ||
    b.minutes - a.minutes ||
    (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) ||
    (a.id < b.id ? -1 : 1)
  const totalMax = config.totalMax ?? config.total
  for (const split of enumerateSplits(config, order)) {
    const usedIds = new Set<string>()
    const clubCount = new Map<string, number>()
    const picks: SolverPick[] = []
    let ok = true
    for (let gi = 0; gi < order.length && ok; gi++) {
      const pos = order[gi]
      const want = split.counts[gi]
      const pool = clean.filter((c) => c.position === pos).sort(compare)
      for (const c of pool) {
        if (picks.filter((p) => p.position === pos).length >= want) break
        if (usedIds.has(c.id)) continue
        const cap = config.maxPerClub
        if (cap !== null && (clubCount.get(c.clubCode) ?? 0) >= cap) continue
        usedIds.add(c.id)
        clubCount.set(c.clubCode, (clubCount.get(c.clubCode) ?? 0) + 1)
        picks.push({ id: c.id, name: c.name, clubCode: c.clubCode, position: c.position, score: c.score, minutes: c.minutes })
      }
      if (picks.filter((p) => p.position === pos).length < want) ok = false
    }
    if (!ok) continue
    const totalSize = picks.length
    if (totalSize < config.total || totalSize > totalMax) continue
    const used = { GK: 0, DF: 0, MF: 0, FW: 0 } as Record<XIPosition, number>
    for (const p of picks) used[p.position]++
    const totalScore = picks.reduce((sum, p) => sum + p.score, 0)
    const cappedClubs = config.maxPerClub === null
      ? []
      : [...new Set(picks.map((p) => p.clubCode))]
          .filter((club) => picks.filter((p) => p.clubCode === club).length === config.maxPerClub)
          .sort()
    return {
      picks,
      used,
      formation: `${used.DF}-${used.MF}-${used.FW}`,
      feasible: true,
      cappedClubs,
      explanations: [],
      totalScore,
      ...base,
    }
  }
  return {
    picks: [], used: { GK: 0, DF: 0, MF: 0, FW: 0 }, formation: '', feasible: false,
    cappedClubs: [], explanations: [], totalScore: 0, ...base,
  }
}

/**
 * Documented fallback chain (docs/operational-research-deep-dive.md §9):
 * strict model → drop the club cap → best-effort partial fill (count first).
 * Every relaxation is disclosed through `capDropped`.
 */
export function solveXIWithFallback(
  candidates: readonly SolverCandidate[],
  config: SolverConfig,
): SolveResult {
  const strict = solveXI(candidates, config)
  if (strict.feasible || config.maxPerClub === null) return strict
  const uncapped = solveXI(candidates, { ...config, maxPerClub: null })
  if (uncapped.feasible) return { ...uncapped, capDropped: true }
  const bestEffort = solveXI(candidates, {
    ...config,
    maxPerClub: null,
    quotas: Object.fromEntries(
      (Object.keys(config.quotas) as XIPosition[]).map(
        (pos) => [pos, { min: 0, max: config.quotas[pos].max }],
      ),
    ) as Record<XIPosition, Quota>,
    total: 0,
    totalMax: config.total,
    fillFirst: true,
  })
  return { ...bestEffort, capDropped: true }
}
