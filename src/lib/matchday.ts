interface Fixture {
  id: string
  status: string
  kickoffAt: string
  matchweek?: number
  homeTeamName: string
  homeTeamCode: string
  awayTeamName: string
  awayTeamCode: string
}

interface Result {
  group?: string
  fixtureId?: number | null
  provisional?: boolean
  savedOnly?: boolean
  preview?: { author: string; excerpt: string; url: string }
  id: string
  league: string
  status: string
  matchDate: string
  homeTeam: { name: string; code: string }
  awayTeam: { name: string; code: string }
  homeScore: number | null
  awayScore: number | null
}

export function upcoming(fixtures: Fixture[], now: number) {
  // Cached lists may include past, completed or inferred "live" fixtures.
  return fixtures
    .filter(
      (f) =>
        f?.status === 'upcoming' &&
        Date.parse(f.kickoffAt) > now &&
        f.homeTeamName &&
        f.awayTeamName &&
        f.homeTeamCode &&
        f.awayTeamCode,
    )
    .sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt))
}

export function completed(matches: Result[], now: number) {
  return matches.filter(
    (m) =>
      m?.league === 'EPL' &&
      m.status === 'completed' &&
      Date.parse(m.matchDate) <= now &&
      m.homeTeam?.name &&
      m.awayTeam?.name,
  )
}

export function scoreline(home: number | null, away: number | null) {
  return home != null &&
    away != null &&
    Number.isInteger(home) &&
    Number.isInteger(away) &&
    home >= 0 &&
    away >= 0
    ? `${home} – ${away}`
    : 'Score pending'
}

export interface Votes {
  votes: { teamCode: string; score: number; count: number }[]
  myVotes: { teamCode: string; score: number }[]
}

export function clubVote(data: Votes | undefined, code: string) {
  return data?.votes.find(
    (v) =>
      v.teamCode === code &&
      Number.isInteger(v.count) &&
      v.count > 0 &&
      Number.isFinite(v.score) &&
      v.score >= 0 &&
      v.score <= 100,
  )
}

export async function castVote(sessionId: string, teamCode: string, score: number) {
  const response = await fetch('/api/fan-vote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, teamCode, score }),
    signal: AbortSignal.timeout(12000),
  })
  if (response.status === 429) throw new Error('Too many votes. Try again in a minute.')
  if (response.ok) {
    const { success, vote } = await response.json()
    if (
      success === true &&
      vote?.teamCode === teamCode &&
      vote.score === score &&
      vote.sessionId === sessionId
    )
      return
  }
  throw new Error('Vote unconfirmed')
}
