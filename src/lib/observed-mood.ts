import { evidencedRating } from './fan-rating.ts'
import { SHRINKAGE_KAPPA, wilsonLower } from './scoring.ts'

// This is a sample-size cue, never a claim of statistical significance.
// Below kappa, the neutral prior has more weight than the observations.
export function observedMood(stats: {P?: number; T: number; raw?: number}, url: unknown) {
  const {P, T, raw} = stats
  if (P === undefined || !Number.isSafeInteger(P) || !Number.isSafeInteger(T) || T < 1 || P < 0 || P > T)
    return null
  const mood = evidencedRating(raw, url)
  if (!mood) return null
  return {
    ...mood, positive: P, total: T, early: T < SHRINKAGE_KAPPA,
    supportFloor: Math.floor(100 * wilsonLower(P / T, T)),
  }
}
