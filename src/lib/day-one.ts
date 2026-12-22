import { postIdentity, type FanEdition } from './fan-xi.ts'
import { liveUrl } from './round-feeds.ts'
import { evidencedRating } from './fan-rating.ts'

export const day = 86400000
export type Round = {
  week: number
  // Trusted match feed. Every key is an FPL fixture ID, every value actual FT in UTC.
  finishes: Record<string, string>
  ratings?: Record<
    string,
    { value: number; url: string; matches?: { bps: number; fixture: number; percent: number }[] }
  >
}
export function deadline(
  round: Round,
  fixtures: { id: number; event: number | null; finished: boolean; kickoff_time: string | null }[],
) {
  const games = fixtures.filter((f) => f.event === round.week)
  if (!games.length || games.length !== Object.keys(round.finishes).length) return null
  const times = games.map((f) => {
    const stamp = round.finishes[f.id]
    const ft = Date.parse(stamp)
    const start = Date.parse(f.kickoff_time ?? '')
    return f.finished &&
      stamp?.endsWith('Z') &&
      start >= Date.UTC(2026, 6) &&
      ft < Date.UTC(2027, 6) &&
      ft > start
      ? ft
      : NaN
  })
  const latest = Math.max(...times)
  return Number.isFinite(latest) ? latest + day : null
}

export function calculate(P: number, N: number, U: number, official?: number | null, k = 5) {
  const T = P + N + U
  if (!T || ![P, N, U, T].every((n) => Number.isSafeInteger(n) && n >= 0) || !Number.isFinite(k) || k < 0)
    return null
  const net = (P - N) / T
  const raw = (net + 1) * 50
  const smoothed = (T * raw + k * 50) / (T + k)
  // An absent or invalid 0–10 rating means fan-only, never an implicit zero.
  const epl = typeof official === 'number' && official >= 0 && official <= 10 ? official * 10 : null
  const final = epl === null ? smoothed : (7 * smoothed + 3 * epl) / 10
  return { P, N, U, T, net, raw, smoothed, epl, final }
}

export type Vote = { name: string; club: string; mood: string; player: number }
const positive = new Set(['Outstanding', 'Excellent', 'Box Office', 'Good', 'Thrilled', 'Pleased'])
const negative = new Set([
  'Below average',
  'Disappointing',
  'Poor',
  'Very poor',
  'Dreadful',
  'Concerned',
  'Frustrated',
])
const key = (club: string, name: string) => club + '|' + name.trim().toLowerCase().replace(/\s+/g, ' ')

// Shared read-time computation for a reviewed edition: dedupe posts, join
// unambiguous ballots, smooth reactions and evidence-gate every candidate.
// The Day+1 freeze and the provisional living layer both derive from this one
// pool — a single implementation, never forked.
export function buildPool(edition: FanEdition, round: Round, votes: Vote[]) {
  return edition.players.flatMap((p) => {
    const name = key(p.clubCode, p.name)
    if (
      !p.playerId.trim() ||
      edition.players.some((q) => q !== p && (q.playerId === p.playerId || key(q.clubCode, q.name) === name))
    )
      return []
    const seen = new Set<string>()
    const posts = p.posts.filter((post) => {
      const link = postIdentity(post.url)
      if (!link || !post.authorKey.trim() || ![-1, 0, 1].includes(post.stance) || seen.has(link.id))
        return false
      seen.add(link.id)
      return true
    })
    const proof = posts.find((post) => post.excerpt?.trim())
    if (!proof) return []
    const matched = votes.filter((v) => key(v.club, v.name) === name)
    const ballots = new Set(matched.map((v) => v.player)).size === 1 ? matched : []
    const values = posts.map((r) => r.stance)
    for (const v of ballots) {
      if (positive.has(v.mood)) values.push(1)
      else if (negative.has(v.mood)) values.push(-1)
      else if (['Balanced', 'Mixed'].includes(v.mood)) values.push(0)
    }
    const count = (n: number) => values.filter((v) => v === n).length
    const rating = round.ratings?.[p.playerId]
    const official =
      rating &&
      (rating.url === liveUrl(round.week) || /^https:\/\/(?:www\.)?premierleague\.com\//i.test(rating.url))
        ? rating
        : null
    const stats = calculate(count(1), count(-1), count(0), official?.value)
    if (!stats || !evidencedRating(stats.final, proof.url)) return []
    const sources: Partial<Record<'reddit' | 'x', number>> = {}
    for (const platform of ['reddit', 'x'] as const) {
      const rows = posts.filter((r) => postIdentity(r.url)?.platform === platform)
      if (rows.length) sources[platform] = 50 * (1 + rows.reduce((s, r) => s + r.stance, 0) / rows.length)
    }
    return [
      {
        playerId: p.playerId,
        playerName: p.name,
        teamCode: p.clubCode,
        position: p.position,
        sentiment: stats.final,
        pulseScore: stats.final,
        stats,
        playerPosts: stats.T,
        links: posts.map((r) => r.url),
        bpsMatches: official?.matches,
        officialUrl: stats.epl === null ? null : official?.url,
        evidenceUrl: proof.url,
        quote: proof.excerpt,
        sources,
        matchInfo: '',
        photoUrl: null,
        trend: 'stable' as const,
      },
    ]
  })
}

export type PoolRow = ReturnType<typeof buildPool>[number]

// Elite XI takes first priority in a shallow pool; Crisis XI is built only from
// the players it leaves behind, so the two boards never share a player.
export function pickBoards(pool: readonly PoolRow[]) {
  const used = new Set<string>()
  function pick(direction: number) {
    const sorted = [...pool].sort(
      (a, b) =>
        direction * (b.stats.final - a.stats.final) ||
        b.stats.T - a.stats.T ||
        (a.playerId < b.playerId ? -1 : 1),
    )
    const rows: (PoolRow & { order: number })[] = []
    for (const position of 'GK DF DF DF DF MF MF MF FW FW FW'.split(' ')) {
      const next = sorted.find((p) => p.position === position && !used.has(p.playerId))
      if (!next) return []
      used.add(next.playerId)
      rows.push({ ...next, order: rows.length })
    }
    return rows
  }
  const totw = pick(1)
  const flops = pick(-1)
  return { totw, flops }
}

export function snapshot(edition: FanEdition, round: Round, votes: Vote[], due: number, now: number) {
  if (!Number.isFinite(due) || now < due || edition.matchweek !== round.week) return null
  const pool = buildPool(edition, round, votes)
  return { matchweek: round.week, due, lockedAt: new Date(now).toISOString(), pool, ...pickBoards(pool) }
}

// Living layer: identical pool and selection before the Day+1 freeze. No due
// gate and no lock stamp — callers label it provisional and never persist it.
export function provisionalBoards(edition: FanEdition, round: Round, votes: Vote[], now: number) {
  if (edition.matchweek !== round.week) return null
  const pool = buildPool(edition, round, votes)
  return {
    matchweek: round.week,
    provisional: true as const,
    computedAt: new Date(now).toISOString(),
    pool,
    ...pickBoards(pool),
  }
}
