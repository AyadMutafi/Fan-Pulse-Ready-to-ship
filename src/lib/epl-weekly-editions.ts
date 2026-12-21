import { evaluatePlayer, validPoints, type RatingInputs } from './player-evaluation.ts'
import { hasEvidence } from './fan-rating.ts'

// Published, reviewed EPL 2026/27 editions only. No edition is approved yet.
// Upstream verifies eligibility, evidence coverage, independent ratings and XI slots
// before publication. Unassessed player-weeks are omitted, including missed fixtures.
export interface WeeklyAssessment extends RatingInputs {
  playerId: string
  name: string
  clubCode: string
  position: string
  evidenceUrl: string
  postsUrl?: string
  xi?: { type: 'totw' | 'flops'; slot: number }
}

export interface WeeklyEdition {
  matchweek: number
  publishedAt: string
  players: readonly WeeklyAssessment[]
}

// Validate at publication/build time so a duplicate cannot award the same week twice.
export function checkedEditions(editions: readonly WeeklyEdition[]) {
  const weeks = new Set<number>()
  for (const { matchweek, players, publishedAt } of editions) {
    if (!Number.isInteger(matchweek) || matchweek < 1 || matchweek > 38 ||
        weeks.has(matchweek) || !Number.isFinite(Date.parse(publishedAt))) {
      throw new Error('Invalid EPL edition')
    }
    weeks.add(matchweek)
    const ids = new Set<string>()
    const slots = new Set<string>()
    for (const player of players) {
      if (!player.playerId.trim() || ids.has(player.playerId) ||
          !evaluatePlayer(player) || (player.sentiment !== null && !validPoints(player.sentiment)) ||
          !hasEvidence(player.evidenceUrl)) {
        throw new Error('Invalid assessed player-week')
      }
      ids.add(player.playerId)
      if (player.xi) {
        const { type, slot } = player.xi
        const key = `${type}:${slot}`
        if (!Number.isInteger(slot) || slot < 0 || slot > 10 || slots.has(key)) {
          throw new Error('Invalid weekly XI slot')
        }
        slots.add(key)
      }
    }
  }
  return editions
}

export const publishedEplWeeks = checkedEditions([])

export function seasonLeaders(editions: readonly WeeklyEdition[], order: 'total' | 'average' = 'total') {
  const players = new Map<string, {
    latest: WeeklyAssessment; week: number; weeks: number; total: number; fallbackWeeks: number
  }>()
  for (const edition of editions) {
    for (const row of edition.players) {
      const rating = evaluatePlayer(row)
      if (!rating) continue
      const entry = players.get(row.playerId) ?? {
        latest: row, week: edition.matchweek, weeks: 0, total: 0, fallbackWeeks: 0,
      }
      entry.total += rating.units
      if (rating.method === 'team') entry.fallbackWeeks++
      entry.weeks++
      if (edition.matchweek >= entry.week) {
        entry.latest = row
        entry.week = edition.matchweek
      }
      players.set(row.playerId, entry)
    }
  }
  // Compare fractions before rounding so equal averages share a rank.
  type Points = { total: number; weeks: number }
  const compare = (a: Points, b: Points) => order === 'average'
    ? b.total * a.weeks - a.total * b.weeks
    : b.total - a.total
  const sorted = [...players.values()].sort((a, b) =>
    compare(a, b) || a.latest.playerId.localeCompare(b.latest.playerId))
  let rank = 0
  return sorted.flatMap((entry, i) => {
    if (!i || compare(entry, sorted[i - 1]) !== 0) rank = i + 1
    return rank <= 5 ? [{
      rank, player: entry.latest, weeks: entry.weeks,
      ratingScore: entry.total / (1000 * entry.weeks), fallbackWeeks: entry.fallbackWeeks,
    }] : []
  })
}

// Reviewed player posts only. Keep performance and club mood out of both XIs.
export { selectFanXI as weeklyXI } from './fan-xi.ts'
