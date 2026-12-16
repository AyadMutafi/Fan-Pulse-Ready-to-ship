import { hasEvidence } from './fan-rating.ts'

// Published, reviewed EPL 2026/27 editions only. No edition is approved yet.
// Upstream verifies eligibility, evidence coverage, independent ratings and XI slots
// before publication. Unassessed player-weeks are omitted, including missed fixtures.
export interface WeeklyAssessment {
  playerId: string
  name: string
  clubCode: string
  position: string
  evidenceUrl: string
  // Frozen normalized scores in hundredths on the 0–100 scale.
  sentiment: number
  matchRating: number | null
  xi?: { type: 'totw' | 'flops'; slot: number }
}

export interface WeeklyEdition {
  matchweek: number
  publishedAt: string
  players: readonly WeeklyAssessment[]
}

// Validate at publication/build time so a duplicate cannot award the same week twice.
function validBasisPoints(n: number) {
  return Number.isInteger(n) && n >= 0 && n <= 10000
}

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
          !validBasisPoints(player.sentiment) || (player.matchRating !== null && !validBasisPoints(player.matchRating)) ||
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

export function seasonLeaders(editions: readonly WeeklyEdition[]) {
  const players = new Map<string, {
    latest: WeeklyAssessment; week: number; weeks: number; total: number; sentimentSum: number
  }>()
  for (const edition of editions) {
    for (const row of edition.players) {
      if (row.matchRating === null) continue
      const entry = players.get(row.playerId) ?? {
        latest: row, week: edition.matchweek, weeks: 0, total: 0, sentimentSum: 0,
      }
      entry.total += 7 * row.sentiment + 3 * row.matchRating
      entry.sentimentSum += row.sentiment
      entry.weeks++
      if (edition.matchweek >= entry.week) {
        entry.latest = row
        entry.week = edition.matchweek
      }
      players.set(row.playerId, entry)
    }
  }
  const sorted = [...players.values()].sort((a, b) =>
    b.total - a.total || a.latest.playerId.localeCompare(b.latest.playerId))
  let rank = 0
  return sorted.flatMap((entry, i) => {
    if (!i || entry.total !== sorted[i - 1].total) rank = i + 1
    return rank <= 5 ? [{
      rank, player: entry.latest, weeks: entry.weeks,
      fanSentiment: entry.sentimentSum / (100 * entry.weeks),
    }] : []
  })
}

export function weeklyXI(edition: WeeklyEdition, type: 'totw' | 'flops') {
  return edition.players.flatMap(player => player.xi?.type === type ? [{
    playerName: player.name, teamCode: player.clubCode, position: player.position,
    sentiment: player.sentiment / 100, pulseScore: null, evidenceUrl: player.evidenceUrl,
    order: player.xi.slot, photoUrl: null, matchInfo: '', trend: 'stable' as const,
  }] : []).sort((a, b) => a.order - b.order)
}
