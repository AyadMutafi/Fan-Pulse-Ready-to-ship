import { deadline, snapshot, type Round } from './day-one.ts'
import { ballotSeason } from './player-ballot.ts'
import { publishedFanWeeks } from './published-fan-weeks.ts'
import { fetchEnds, performance, live } from './round-feeds.ts'
import { fetchFixtures, fetchBootstrap, resolveTeamCodes } from './fpl-api'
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
async function timingStore() {
  const db = voteDb()
  await db.$executeRaw`CREATE TABLE IF NOT EXISTS WeeklyTiming(season TEXT NOT NULL, week INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(season,week))`
  return db
}
export async function storedRound(week: number): Promise<Round | undefined> {
  const db = await timingStore()
  const rows = await db.$queryRaw<
    { payload: string }[]
  >`SELECT payload FROM WeeklyTiming WHERE season=${ballotSeason} AND week=${week}`
  return rows.length ? JSON.parse(rows[0].payload) : undefined
}
const retry = new Map<number, number>()
async function discover(fixtures: NonNullable<Awaited<ReturnType<typeof fetchFixtures>>>, token: string) {
  const inputs: Round[] = []
  const weeks = new Set(
    fixtures
      .filter((f) => f.event && f.finished && Date.parse(f.kickoff_time) > Date.now() - 21 * 86400000)
      .map((f) => f.event!),
  )
  for (const week of [...weeks].sort((a, b) => b - a)) {
    const games = fixtures.filter((g) => g.event === week)
    if (!games.every((g) => g.finished && g.kickoff_time) || (await readLock(week))) continue
    const saved = await storedRound(week)
    if (saved && deadline(saved, fixtures)) {
      inputs.push(saved)
      continue
    }
    if ((retry.get(week) ?? 0) > Date.now()) continue
    retry.set(week, Date.now() + 300000)
    try {
      const roster = await fetchBootstrap()
      if (!roster) continue
      const finishes = await fetchEnds(games, roster.teams, token)
      if (!finishes) throw Error('No exact match')
      const round = { week, finishes }
      if (!deadline(round, fixtures)) continue
      const db = await timingStore()
      await db.$executeRaw`INSERT INTO WeeklyTiming(season,week,payload) VALUES(${ballotSeason},${week},${JSON.stringify(round)}) ON CONFLICT(season,week) DO UPDATE SET payload=excluded.payload`
      inputs.push(round)
    } catch {
      console.error('[weekly] Missing verified final whistle for MW', week)
    }
  }
  return inputs
}
export async function runLocks() {
  const inputs = rounds()
  const token = process.env.SPORTMONKS_API_TOKEN?.trim()
  if (!token && !inputs.length) return
  const fixtures = await fetchFixtures(60000)
  if (!fixtures) return
  if (token)
    inputs.push(...(await discover(fixtures, token)).filter((r) => !inputs.some((i) => i.week === r.week)))
  for (const round of inputs) {
    const due = deadline(round, fixtures)
    if (!due || Date.now() < due || (await readLock(round.week))) continue
    const edition = publishedFanWeeks.find((w) => w.matchweek === round.week)
    if (!edition) continue
    if (token) {
      const roster = await fetchBootstrap()
      if (!roster) continue
      const games = fixtures.filter((g) => g.event === round.week)
      const rows = await live(round.week)
      const ratings = performance(edition, games, roster.elements, resolveTeamCodes(roster.teams), rows)
      round.ratings = { ...ratings, ...round.ratings }
    }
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
