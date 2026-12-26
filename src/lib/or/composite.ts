import type { PoolRow } from '../day-one.ts'
import { BOARD_POLICY, scoreRow } from '../scoring.ts'

export type Coverage = 'rating+community' | 'community'
export const WEIGHT_RULE = BOARD_POLICY.composite + ' ' + BOARD_POLICY.missingRating

// The input is the same server-verified pool used by buildTopBoards.
// Convert the result to points only after the shared engine has scored it.
export function compositeScore(row: PoolRow) {
  if (
    !row?.stats ||
    !Number.isSafeInteger(row.stats.T) ||
    row.stats.T <= 0 ||
    !Number.isFinite(row.stats.raw) ||
    !/^https:\/\//.test(row.evidenceUrl) ||
    !row.links?.includes(row.evidenceUrl) ||
    !row.quote?.trim()
  )
    return null
  const result = scoreRow(row)
  const coverage: Coverage = result.renormalized ? 'community' : 'rating+community'
  return { score: result.composite * 100, coverage }
}
