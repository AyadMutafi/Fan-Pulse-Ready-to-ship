type Team = { code: string; name: string }
type Club = Team & { points: number; difference: number; scored: number; form: string[] }
type Game = {
  homeTeamCode: string
  awayTeamCode: string
  homeScore: number | null
  awayScore: number | null
  kickoffAt: Date
  provisional: boolean
}

export function leagueTable(teams: Team[], games: Game[]) {
  const clubs = new Map(teams.map(team => [team.code, {
    ...team, points: 0, difference: 0, scored: 0, form: [] as string[],
  }]))
  if (!games.length || clubs.size !== teams.length) return null

  function record(row: Club, goals: number, conceded: number) {
    row.scored += goals
    row.difference += goals - conceded
    row.points += goals > conceded ? 3 : goals === conceded ? 1 : 0
    row.form.push(goals > conceded ? 'W' : goals === conceded ? 'D' : 'L')
  }

  for (const game of [...games].sort((a, b) => +a.kickoffAt - +b.kickoffAt)) {
    const home = clubs.get(game.homeTeamCode)
    const away = clubs.get(game.awayTeamCode)
    const { homeScore, awayScore } = game
    if (!home || !away || home === away || homeScore == null || awayScore == null ||
        !Number.isInteger(homeScore) || !Number.isInteger(awayScore) || homeScore < 0 || awayScore < 0) return null
    record(home, homeScore, awayScore)
    record(away, awayScore, homeScore)
  }
  const compare = (a: Club, b: Club) =>
    b.points - a.points || b.difference - a.difference || b.scored - a.scored
  const sorted = [...clubs.values()].sort((a, b) => compare(a, b) || a.name.localeCompare(b.name))
  let rank = 0
  return {
    provisional: games.some(game => game.provisional),
    rows: sorted.map((club, i) => {
      if (i === 0 || compare(sorted[i - 1], club)) rank = i + 1
      return { ...club, rank, played: club.form.length, form: club.form.slice(-5) }
    }),
  }
}

export type LeagueTable = ReturnType<typeof leagueTable>
