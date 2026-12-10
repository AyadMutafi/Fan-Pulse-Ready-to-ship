interface CompletedFixture {
  homeTeamCode: string
  awayTeamCode: string
  homeScore: number | null
  awayScore: number | null
}

export interface ClubResult {
  goalsFor: number
  goalsAgainst: number
  opponent: string
  result: 'W' | 'D' | 'L'
}

/** Builds club results only. Season totals cannot establish player events in a fixture. */
export function getClubResults(fixtures: readonly CompletedFixture[]): Map<string, ClubResult[]> {
  const clubs = new Map<string, ClubResult[]>()
  function add(club: string, opponent: string, goalsFor: number, goalsAgainst: number) {
    const result = goalsFor > goalsAgainst ? 'W' : goalsFor < goalsAgainst ? 'L' : 'D'
    const entry = { goalsFor, goalsAgainst, opponent, result } satisfies ClubResult
    const results = clubs.get(club)
    if (results) results.push(entry)
    else clubs.set(club, [entry])
  }
  for (const { homeTeamCode, awayTeamCode, homeScore, awayScore } of fixtures) {
    if (homeScore === null || awayScore === null) continue
    add(homeTeamCode, awayTeamCode, homeScore, awayScore)
    add(awayTeamCode, homeTeamCode, awayScore, homeScore)
  }
  return clubs
}

export function formatClubResults(results: readonly ClubResult[] = []): string {
  return results.map(({ goalsFor, goalsAgainst, result, opponent }) =>
    `${goalsFor}–${goalsAgainst} ${result} vs ${opponent}`
  ).join(' · ')
}
