// Reviewed inputs are hundredths of a point on a 0–100 scale.
// Keep the integer numerator for cumulative standings, including exact ties.
export const minimumPlayerPosts = 2
export const ratingLevels = [
  { emoji: '😡', label: 'Dreadful' },
  { emoji: '😣', label: 'Very poor' },
  { emoji: '😞', label: 'Poor' },
  { emoji: '😕', label: 'Disappointing' },
  { emoji: '😐', label: 'Below average' },
  { emoji: '🙂', label: 'Average' },
  { emoji: '👍', label: 'Good' },
  { emoji: '👏', label: 'Very good' },
  { emoji: '🔥', label: 'Excellent' },
  { emoji: '🤩', label: 'Outstanding' },
] as const

export function ratingLevel(score: unknown) {
  if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100) return
  return ratingLevels[Math.min(9, Math.floor(score / 10))]
}

export type RatingInputs = {
  playerPosts: number
  sentiment: number | null
  teamSentiment?: number | null
  matchRating: number | null
}
export function validPoints(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 10000
}
export function evaluatePlayer(input: RatingInputs) {
  const { playerPosts, sentiment, matchRating, teamSentiment } = input
  if (!validPoints(matchRating) || !Number.isSafeInteger(playerPosts) || playerPosts < 0) return null
  if (playerPosts >= minimumPlayerPosts) {
    if (!validPoints(sentiment)) return null
    return { units: 7 * sentiment + 3 * matchRating, method: 'player' as const }
  }
  if (!validPoints(teamSentiment)) return null
  return { units: 8 * matchRating + 2 * teamSentiment, method: 'team' as const }
}
export type RatingMethod = NonNullable<ReturnType<typeof evaluatePlayer>>['method']
export const ratingRule = 'With at least two distinct player posts, the rating uses 70% player sentiment and 30% independent match rating. With fewer, it uses 80% independent match rating and 20% overall club sentiment from FanPulse votes.'
