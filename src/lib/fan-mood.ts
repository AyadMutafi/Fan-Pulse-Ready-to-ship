import { fanRating, validScore } from './fan-rating'

/** Use the displayed whole-number club average for both text and emoji. */
export function fanMood(value: number) {
  const mood = validScore(value) ? fanRating(Math.round(value)) : null
  return mood
}
