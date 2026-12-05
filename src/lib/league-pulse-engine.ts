// Internal replay of provisional A1 rules. Standings publication requires calibration.
export const AWAITING = 'Awaiting enough fan reactions'
export interface Opinion {
  id: string
  author: string
  player: string
  fixture: string
  event: string
  slot: string
  type: string
  direction: -1 | 0 | 1 | null
}
export interface Week {
  player: string
  week: string
  fixtures: string[]
  slots: { id: string; complete: boolean }[]
  identityResolved: boolean
  integrityClear: boolean
  opinions: Opinion[]
}
export function computeLeaguePulseScore(w: Week) {
  const slots = new Map(w.slots.map((s) => [s.id, s.complete]))
  const completed = [...slots.values()].filter(Boolean).length
  const authors = new Map<string, Opinion[]>(),
    seen = new Map<string, Opinion>()
  const conflicting = new Set<string>()
  const ordered = [...w.opinions].sort(
    (a, b) =>
      Date.parse(a.event) - Date.parse(b.event) || a.id.localeCompare(b.id),
  )
  for (const p of ordered) {
    if (
      !p.id ||
      !p.author ||
      !Number.isFinite(Date.parse(p.event)) ||
      !slots.get(p.slot) ||
      p.player !== w.player ||
      !w.fixtures.includes(p.fixture) ||
      p.type !== 'PERFORMANCE_OPINION' ||
      ![-1, 0, 1].includes(p.direction as number)
    )
      continue
    const previous = seen.get(p.id)
    if (
      previous &&
      (previous.author !== p.author ||
        previous.fixture !== p.fixture ||
        previous.direction !== p.direction)
    )
      conflicting.add(p.id)
    if (!previous) seen.set(p.id, p)
  }
  for (const p of seen.values()) {
    if (conflicting.has(p.id)) continue
    const list = authors.get(p.author) ?? []
    if (list.length < 3) list.push(p)
    authors.set(p.author, list)
  }
  const retained = [...authors.values()].flat()
  const P = retained.length,
    U = authors.size,
    R = slots.size ? completed / slots.size : null
  const assessed = !!(
    w.identityResolved &&
    w.integrityClear &&
    w.fixtures.length &&
    slots.size === w.slots.length &&
    P >= 20 &&
    U >= 10 &&
    R !== null &&
    R >= 0.75
  )
  // Six is divisible by every possible per-author post count after the cap.
  const signed = [...authors.values()].reduce(
    (total, list) =>
      total +
      (6 / list.length) * list.reduce((sum, p) => sum + p.direction!, 0),
    0,
  )
  const exact = assessed ? { n: 50 * (6 * U + signed), d: 6 * U } : null
  const round = (n: number, d: number) => Math.floor((2 * n + d) / (2 * d))
  return {
    P,
    U,
    R,
    completed,
    scheduled: slots.size,
    members: retained.map((p) => p.id),
    exact,
    score: exact ? round(10 * exact.n, exact.d) / 10 : null,
    pointsTenths: exact ? round(exact.n, exact.d) : null,
    status: assessed ? 'Provisional' : AWAITING,
  }
}
type Fraction = { n: number; d: number }
function descending(a: Fraction | null, b: Fraction | null) {
  if (!a || !b) return Number(!!b) - Number(!!a)
  return b.n * a.d - a.n * b.d
}
export type Candidate = {
  id: string
  club: string
  position: string
  score: Fraction
  coverage: Fraction
  authors: number
}
export function selectXI(pool: Candidate[], flops = false, formation = false) {
  const ordered = [...pool].sort(
    (a, b) =>
      (flops ? -1 : 1) * descending(a.score, b.score) ||
      descending(a.coverage, b.coverage) ||
      b.authors - a.authors ||
      a.id.localeCompare(b.id),
  )
  const ids = new Set<string>()
  const eligible = ordered.filter((p) => !ids.has(p.id) && ids.add(p.id))
  if (!formation) return eligible.slice(0, 11)
  const capacity: Record<string, number> = { GK: 1, DEF: 4, MID: 3, FWD: 3 }
  const players = eligible.filter(
    (p) => p.club && Object.hasOwn(capacity, p.position),
  )
  // Bipartite max flow on residual club/position capacities.
  function attainable(remaining: Candidate[], selected: Candidate[]) {
    const edges = new Map<string, Map<string, number>>()
    function add(a: string, b: string, n: number) {
      if (!edges.has(a)) edges.set(a, new Map())
      const row = edges.get(a)!
      row.set(b, (row.get(b) ?? 0) + n)
    }
    for (const club of new Set(remaining.map((p) => p.club)))
      add(
        'start',
        'c:' + club,
        3 - selected.filter((p) => p.club === club).length,
      )
    for (const [pos, num] of Object.entries(capacity))
      add(
        'p:' + pos,
        'end',
        num - selected.filter((p) => p.position === pos).length,
      )
    for (const p of remaining) add('c:' + p.club, 'p:' + p.position, 1)
    let count = 0
    function augment(node: string, seen: Set<string>): boolean {
      if (node === 'end') return true
      seen.add(node)
      for (const [next, n] of edges.get(node) ?? [])
        if (n > 0 && !seen.has(next) && augment(next, seen)) {
          add(node, next, -1)
          add(next, node, 1)
          return true
        }
      return false
    }
    while (augment('start', new Set())) count++
    return count
  }
  const selected: Candidate[] = [],
    goal = attainable(players, [])
  for (const [i, p] of players.entries()) {
    if (selected.length === goal) break
    if (
      selected.filter((x) => x.club === p.club).length >= 3 ||
      selected.filter((x) => x.position === p.position).length >=
        capacity[p.position]
    )
      continue
    const trial = [...selected, p]
    if (trial.length + attainable(players.slice(i + 1), trial) >= goal)
      selected.push(p)
  }
  return selected
}
export type Frozen = {
  id: string
  week: string
  pointsTenths: number | null
  score: Fraction | null
  complete: number
  scheduled: number
}
// Inputs belong to one season, scope and effective methodology version.
export function standings(rows: Frozen[], latest: string) {
  const unique = new Map<string, Frozen>()
  for (const r of rows) {
    if (r.week > latest) continue
    const key = JSON.stringify([r.id, r.week])
    const prior = unique.get(key)
    if (
      prior &&
      (prior.pointsTenths !== r.pointsTenths ||
        descending(prior.score, r.score) !== 0 ||
        prior.complete !== r.complete ||
        prior.scheduled !== r.scheduled)
    )
      throw Error('Conflicting frozen records')
    unique.set(key, r)
  }
  const byPlayer = new Map<string, Frozen[]>()
  for (const r of unique.values())
    byPlayer.set(r.id, [...(byPlayer.get(r.id) ?? []), r])
  const totals = [...byPlayer].flatMap(([id, weeks]) => {
    const assessed = weeks.filter((w) => w.pointsTenths !== null)
    if (!assessed.length) return []
    const d = weeks.reduce((s, w) => s + w.scheduled, 0)
    return [
      {
        id,
        total: assessed.reduce((s, w) => s + w.pointsTenths!, 0),
        latest: weeks.find((w) => w.week === latest)?.score ?? null,
        coverage: d
          ? { n: weeks.reduce((s, w) => s + w.complete, 0), d }
          : null,
      },
    ]
  })
  const compare = (a: (typeof totals)[number], b: (typeof totals)[number]) =>
    b.total - a.total ||
    descending(a.latest, b.latest) ||
    descending(a.coverage, b.coverage)
  totals.sort((a, b) => compare(a, b) || a.id.localeCompare(b.id))
  let rank = 0
  return totals.map((row, i) => {
    if (i === 0 || compare(row, totals[i - 1])) rank = i + 1
    return { ...row, rank }
  })
}
