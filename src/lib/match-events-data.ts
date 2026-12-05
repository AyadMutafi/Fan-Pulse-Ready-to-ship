export interface MatchEvent {
  id: string
  matchId: string
  matchName: string // "ARG 3-0 ALG"
  group: string // "J"
  minute: number // 42
  type: 'goal' | 'card' | 'var' | 'substitution'
  playerName: string
  teamCode: string
  teamName: string
  teamFlag: string
  // Sentiment shift attributed to this event (0-100 scale).
  // Positive = swing toward scoring team's fans; negative = frustration for opponent.
  sentimentDelta: number
  // Description shown in the feed.
  description: string
  tags?: string[]
}
// Legacy event examples and estimated sentiment deltas are excluded.
export const MATCH_EVENTS: MatchEvent[] = []
export function getEventsByMatchId(_matchId: string): MatchEvent[] {
  return []
}
export function getRecentEvents(_limit = 8): MatchEvent[] {
  return []
}
