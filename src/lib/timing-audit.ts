import { ballotSeason } from './player-ballot.ts'
import { deadline, type Round } from './day-one.ts'

// Read only. storedRound() initializes a table, so do not call it here.
export async function auditTiming(db: Pick<import('@prisma/client').PrismaClient, '$queryRaw'>,
  schedule: () => Promise<Parameters<typeof deadline>[1] | null>) {
  const tables = await db.$queryRaw<{ name: string }[]>`SELECT name FROM sqlite_master WHERE type='table' AND name='WeeklyTiming'`
  if (!tables.length) return { table: false, stored: [], complete: [] }
  const rows = await db.$queryRaw<{ week: number | bigint; payload: string }[]>`SELECT week, payload FROM WeeklyTiming
    WHERE season = ${ballotSeason} AND week BETWEEN 1 AND 15 ORDER BY week`
  const stored = rows.map(r => Number(r.week))
  const games = rows.length ? await schedule() : []
  if (!games) return { table: true, stored, complete: null }
  const complete = rows.flatMap(row => {
    try {
      const r: Round = JSON.parse(row.payload)
      const fixtures = games.filter(g => g.event === r.week)
      const due = deadline(r, fixtures)
      return r.week === Number(row.week) && fixtures.length === 10 &&
        new Set(fixtures.map(f => f.id)).size === 10 && due && due <= Date.now() ? [r.week] : []
    } catch { return [] }
  })
  return { table: true, stored, complete }
}
