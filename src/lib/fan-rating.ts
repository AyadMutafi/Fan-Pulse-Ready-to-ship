import { sanitizeXPostUrl } from './validate-x-url.ts'

export function validScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
}
export const playerMoods = [
  { floor: 80, emoji: '🤩', label: 'Thrilled' },
  { floor: 65, emoji: '😊', label: 'Pleased' },
  { floor: 45, emoji: '😐', label: 'Balanced' },
  { floor: 25, emoji: '😟', label: 'Concerned' },
  { floor: 0, emoji: '😡', label: 'Frustrated' },
] as const

export function playerMood(value: unknown) {
  return validScore(value) ? playerMoods.find(mood => value >= mood.floor) : undefined
}

export function fanRating(value: unknown) {
  if (!validScore(value)) return null
  const mood = playerMood(value)
  // Preserve the raw tier at fractional boundaries (79.99 must stay below 80).
  return mood ? { emoji: mood.emoji, label: mood.label, score: Math.floor(value) } : null
}

export type FanRating = NonNullable<ReturnType<typeof fanRating>>

export function hasEvidence(url: unknown): url is string {
  if (typeof url === "string" && /^\/epl\/ratings\?fixture=\d+#player-\d+$/.test(url)) return true
  if (typeof url !== 'string' || !/^https:\/\/[^/]+\//.test(url)) return false
  try {
    const parsed = new URL(url)
    return !!parsed.hostname && sanitizeXPostUrl(url) !== null
  } catch {
    return false
  }
}

export function evidencedRating(value: unknown, url: unknown) {
  return hasEvidence(url) ? fanRating(value) : null
}

export function ratingLabel({ label, score }: FanRating) {
  return `Fan rating: ${label}, ${score} out of 100 fan sentiment`
}
