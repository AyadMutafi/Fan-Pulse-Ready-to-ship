import records from './mw18-whistles.json' with {type:'json'}
import type { FPLFixtureRaw } from './fpl-api'

// ESPN end-regular-time wall clocks, verified against all ten FPL fixtures.
// FPL can defer fantasy points settlement until well after the final whistle.
export function confirmed18(games:FPLFixtureRaw[], now:number) {
  if(games.length!==10 || new Set(games.map(g=>g.id)).size!==10) return null
  const finishes:Record<string,string>={}
  for(const game of games) {
    const row=records.find(r=>r.id===game.id)
    if(!row || game.event!==18 || !game.started || !(game.finished||game.finished_provisional) ||
      row.home!==game.team_h || row.away!==game.team_a ||
      row.score[0]!==game.team_h_score || row.score[1]!==game.team_a_score ||
      Date.parse(row.kickoff)!==Date.parse(game.kickoff_time) ||
      !(Date.parse(row.end)>Date.parse(row.kickoff) && Date.parse(row.end)<=now)) return null
    finishes[game.id]=row.end
  }
  return {week:18,finishes}
}

export function confirmedFixtures(fixtures:FPLFixtureRaw[], now=Date.now()){
  if(!confirmed18(fixtures.filter(g=>g.event===18),now))return fixtures
  return fixtures.map(g=>g.event===18?{...g,finished:true}:g)
}
