import type { PoolRow } from './day-one.ts'
import { homeBoards } from './home-boards.ts'
import { evidencedRating } from './fan-rating.ts'

type RoundResult = { matchweek: number; provisional: boolean; pool: readonly PoolRow[] }
type Contribution = { week: number; rank: number; score: number; url: string; raw: number }
type Leader = {
  playerId: string; playerName: string; teamCode: string; position: string
  total: number; reactions: number; results: Contribution[]
}

// Each published Most Hyped finish contributes its unrounded weekly composite.
// Replacements are keyed by week. A frozen result always beats a live result.
export function seasonRanking(rounds: readonly RoundResult[], through: number) {
  const weeks = new Map<number, RoundResult>()
  for (const round of rounds) {
    const w = round.matchweek
    if (w < 1 || w > through || !Number.isInteger(w)) continue
    if (!weeks.has(w) || !round.provisional) weeks.set(w, round)
  }
  const players = new Map<string, Leader>()
  const counted: number[] = []
  const live: number[] = []
  const finishes: {week:number;playerId:string;name:string;team:string;url:string;score:number}[]=[]
  for (const w of [...weeks.keys()].sort((a,b) => a-b)) {
    const round = weeks.get(w)!
    const rows = homeBoards(round.pool).hyped
    const raw = new Map(round.pool.map(p => [p.playerId, p.stats.raw]))
    const seen = new Set<string>()
    for (const p of rows) {
      if (!p.mood || !p.evidenceUrl || seen.has(p.playerId)) continue
      seen.add(p.playerId)
      const previous = players.get(p.playerId)
      const score = p.composite * 100
      finishes.push({week:w,playerId:p.playerId,name:p.playerName,team:p.teamCode,url:p.evidenceUrl,score})
      const results = [...(previous?.results ?? []), {week:w, rank:p.rank, score, url:p.evidenceUrl, raw:raw.get(p.playerId)!}]
      players.set(p.playerId, {
        playerId:p.playerId, playerName:p.playerName, teamCode:p.teamCode, position:p.position,
        total:(previous?.total ?? 0) + score, reactions:(previous?.reactions ?? 0) + p.reactions, results,
      })
    }
    if (seen.size) {
      counted.push(w)
      if (round.provisional) live.push(w)
    }
  }
  const leaders = [...players.values()].sort((a,b) =>
    b.total - a.total || b.reactions - a.reactions ||
    (a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0)
  ).slice(0,5).map(p => ({
    ...p, mood:evidencedRating(p.results.reduce((sum,r) => sum+r.raw,0)/p.results.length, p.results[0].url),
  }))
  return { through, counted, live, leaders, finishes }
}
