import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ballotSeason } from './player-ballot.ts'
import { promote } from './weekly-promotion.ts'
import type { Round } from './day-one.ts'

// Trusted, read-only mount. Separate from FP_PRIVATE_DIR and raw queue files.
// Same {edition, round} contract as recover-history --stage. Never import ratings.
export async function inspectExport(round: Round, due: number, dir = process.env.FP_REVIEWED_DIR) {
  if (!dir) return { state: 'disabled', edition: null }
  try {
    const raw = JSON.parse(await readFile(join(dir, ballotSeason + '-' + round.week + '.json'), 'utf8'))
    const ends = raw?.round?.finishes
    if (raw?.reviewOnly || raw?.round?.week !== round.week || !ends)
      return { state: 'invalid', edition: null }
    if (
      Object.keys(ends).length !== Object.keys(round.finishes).length ||
      !Object.entries(round.finishes).every(([id, end]) => Date.parse(ends[id]) === Date.parse(end))
    )
      return { state: 'timing-mismatch', edition: null }
    const edition = promote(round.week, due, raw.edition)
    return { state: edition ? 'ready' : 'below-bar', edition }
  } catch (err) {
    return { state: (err as NodeJS.ErrnoException).code === 'ENOENT' ? 'missing' : 'invalid', edition: null }
  }
}

export async function reviewedExport(round: Round, due: number, dir = process.env.FP_REVIEWED_DIR) {
  return (await inspectExport(round, due, dir)).edition
}
