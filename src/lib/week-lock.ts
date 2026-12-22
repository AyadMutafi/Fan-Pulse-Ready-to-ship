import { deadline, snapshot, type Round } from './day-one.ts'
import { ballotSeason } from './player-ballot.ts'
import { publishedFanWeeks } from './published-fan-weeks.ts'
import { fetchFixtures } from './fpl-api'
import { voteDb } from './vote-store'

type Locked = NonNullable<ReturnType<typeof snapshot>>
async function storage() {
  const db = voteDb()
  await db.$executeRaw`CREATE TABLE IF NOT EXISTS WeeklyLock (
    season TEXT NOT NULL, week INTEGER NOT NULL, payload TEXT NOT NULL,
    PRIMARY KEY (season,week))`
  return db
}
export async function readLock(week: number) {
  const db = await storage()
  const rows = await db.$queryRaw<{ payload: string }[]>`SELECT payload FROM WeeklyLock
    WHERE season=${ballotSeason} AND (${week}=0 OR week=${week}) ORDER BY week DESC LIMIT 1`
  return rows.length ? (JSON.parse(rows[0].payload) as Locked) : null
}
export function rounds(): Round[] {
  return JSON.parse(process.env.EPL_REVIEWED_ROUNDS ?? '[]')
}
export async function runLocks() {
  const inputs = rounds()
  if (!inputs.length) return
  const fixtures = await fetchFixtures(60000)
  if (!fixtures) return
  for (const round of inputs) {
    const due = deadline(round, fixtures)
    if (!due || Date.now() < due || (await readLock(round.week))) continue
    const edition = publishedFanWeeks.find((w) => w.matchweek === round.week)
    if (!edition) continue
    const db = await storage()
    const tables = await db.$queryRaw<
      { name: string }[]
    >`SELECT name FROM sqlite_master WHERE type='table' AND name='PlayerBallot'`
    const votes = tables.length
      ? await db.playerBallot.findMany({
          where: {
            season: ballotSeason,
            week: round.week,
            fixture: { in: Object.keys(round.finishes).map(Number) },
            updatedAt: { lt: new Date(due) },
          },
          select: { player: true, name: true, club: true, mood: true },
        })
      : []
    const frozen = snapshot(edition, round, votes, due, Date.now())
    if (!frozen) continue
    // Unique key arbitrates concurrent replicas and retries. No update path.
    await db.$executeRaw`INSERT INTO WeeklyLock(season,week,payload)
      VALUES (${ballotSeason},${round.week},${JSON.stringify(frozen)}) ON CONFLICT(season,week) DO NOTHING`
  }
}
export function startLocks() {
  let running = false
  async function tick() {
    if (running) return
    running = true
    try {
      await runLocks()
    } catch {
      console.error('[weekly] Lock failed, retrying next minute')
    } finally {
      running = false
    }
  }
  void tick()
  setInterval(tick, 60000).unref()
}
