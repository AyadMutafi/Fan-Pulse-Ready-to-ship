import { fanRating, validScore } from './fan-rating'

const clubLabels = {
  Thrilled: 'Thrilled',
  Pleased: 'Happy',
  Balanced: 'Neutral',
  Concerned: 'Worried',
  Frustrated: 'Angry',
} as const

/** Use the displayed whole-number club average for both text and emoji. */
export function fanMood(value: number) {
  const mood = validScore(value) ? fanRating(Math.round(value)) : null
  return mood && { ...mood, label: clubLabels[mood.label] }
}
