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

export const reactionReasons = ['Tactics', 'Finishing', 'Defence', 'Officiating', 'Team selection'] as const
export type ReactionReason = typeof reactionReasons[number]

export function isReason(value: unknown): value is ReactionReason {
  return reactionReasons.some(reason => value === reason)
}

export function savedReason(context: string) {
  const value = context.startsWith('CLUB:') ? context.slice(5) : null
  return isReason(value) ? value : null
}

export interface Votes {
  votes: { teamCode: string; score: number; count: number; split?: { positive: number; mixed: number; negative: number } }[]
  myVotes: { teamCode: string; score: number; reason?: ReactionReason | null }[]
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

// Keep the original aggregate available for server/pilot calculations.
// Club cards and standings reveal only the current session's voted clubs.
export function revealedVote(data: Votes | undefined, code: string) {
  return data?.myVotes.some(v => v.teamCode === code) ? clubVote(data, code) : undefined
}

export async function castVote(sessionId: string, teamCode: string, score: number, reason?: ReactionReason | null) {
  const response = await fetch('/api/fan-vote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, teamCode, score, reason }),
    signal: AbortSignal.timeout(12000),
  })
  if (response.status === 429) throw new Error('Too many votes. Try again in a minute.')
  if (response.ok) {
    const { success, vote } = await response.json()
    if (
      success === true &&
      vote?.teamCode === teamCode &&
      vote.score === score &&
      vote.sessionId === sessionId &&
      (reason === undefined || vote.reason === reason)
    )
      return
  }
  throw new Error('Vote unconfirmed')
}
