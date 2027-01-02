import { reviewedExport } from './reviewed-export.ts'
import { promote } from './weekly-promotion.ts'
import { socialWeek, xLimit, redditEnabled } from './social-week.ts'
import { deadline, provisionalBoards, snapshot, type Round } from './day-one.ts'
import { ballotSeason } from './player-ballot.ts'
import { publishedFanWeeks } from './published-fan-weeks.ts'
import { fetchEnds, performance, live } from './round-feeds.ts'
import { fetchFixtures, fetchBootstrap, resolveTeamCodes } from './fpl-api'
import { voteDb } from './vote-store'

type Locked = NonNullable<ReturnType<typeof snapshot>> & { source?: 'curated' | 'reviewed' | 'social' }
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
// Atomically reserve ten possible returned posts per X search, even after errors.
export async function reserveReads(limit: number) {
  if (!Number.isSafeInteger(limit) || limit < 10) return false
  const db = voteDb()
  await db.$executeRaw`CREATE TABLE IF NOT EXISTS WeeklyXBudget(month TEXT PRIMARY KEY, reserved INTEGER NOT NULL)`
  const month = new Date().toISOString().slice(0, 7)
  const changed = await db.$executeRaw`INSERT INTO WeeklyXBudget(month,reserved) VALUES(${month},10)
 ON CONFLICT(month) DO UPDATE SET reserved=reserved+10 WHERE reserved+10<=${limit}`
  return changed === 1
}
const socialRetry = new Map<number, { retryAt: number; candidates: number }>()
export function lastSocialAttempt(week: number) {
  return socialRetry.get(week)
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
    const automated =
      !!(process.env.REDDIT_APPROVED === '1' || process.env.FANPULSE_X_MONTHLY_POSTS) &&
      (redditEnabled(process.env) || xLimit(process.env) > 0)
    const curated = publishedFanWeeks.find((w) => w.matchweek === round.week)
    const reviewed = curated ? null : await reviewedExport(round, due)
    let edition = curated ?? reviewed
    if (!edition && !automated) continue
    if (token || (!edition && automated)) {
      if (
        !edition && automated &&
        (Date.now() < due + 30000 ||
          Date.now() > due + 86400000 ||
          (socialRetry.get(round.week)?.retryAt ?? 0) > Date.now())
      )
        continue
      const roster = await fetchBootstrap()
      if (!roster) continue
      const games = fixtures.filter((g) => g.event === round.week)
      const rows = await live(round.week)
      if (!edition && automated) {
        const attempt = { retryAt: Date.now() + 3600000, candidates: 0 }
        socialRetry.set(round.week, attempt)
        const collected = await socialWeek(
          round.week,
          games,
          roster.teams,
          roster.elements,
          resolveTeamCodes(roster.teams),
          rows,
          due,
          process.env,
          () => reserveReads(xLimit(process.env)),
        )
        attempt.candidates = collected?.players.length ?? 0
        edition = promote(round.week, due, collected)
        if (!edition) {
          console.warn('[weekly] No verified player reactions', round.week)
          continue
        }
      }
      if (!edition) continue
      const ratings = performance(edition, games, roster.elements, resolveTeamCodes(roster.teams), rows)
      round.ratings = { ...ratings, ...round.ratings }
    }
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
      VALUES (${ballotSeason},${round.week},${JSON.stringify({ ...frozen, source: curated ? 'curated' : reviewed ? 'reviewed' : 'social' })}) ON CONFLICT(season,week) DO NOTHING`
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

// ── Living layer ──────────────────────────────────────────────────────────────
// Provisional boards for the window between full time and the Day+1 freeze.
// Strictly read-only: no WeeklyLock or WeeklyTiming writes, and it yields as
// soon as a lock exists. Every reaction counted so far feeds the living layer;
// the freeze later cuts at its own due, so late reactions never rewrite history.
type Provisional = NonNullable<ReturnType<typeof provisionalBoards>>
const provisionalMemo = new Map<number, { until: number; value: Provisional | null }>()
async function computeProvisional(week: number): Promise<Provisional | null> {
  const edition = publishedFanWeeks.find((w) => w.matchweek === week)
  if (!edition) return null
  const fixtures = await fetchFixtures(60000)
  if (!fixtures) return null
  const games = fixtures.filter((f) => f.event === week)
  // FPL full-time flags gate the living layer; exact whistle timing stays a
  // lock-path concern, so no SPORTMONKS token is required here.
  if (!games.length || !games.every((g) => g.finished)) return null
  if (await readLock(week)) return null
  const round = (await storedRound(week)) ?? { week, finishes: {} }
  const db = await storage()
  const tables = await db.$queryRaw<
    { name: string }[]
  >`SELECT name FROM sqlite_master WHERE type='table' AND name='PlayerBallot'`
  const votes = tables.length
    ? await db.playerBallot.findMany({
        where: { season: ballotSeason, week, fixture: { in: games.map((g) => g.id) } },
        select: { player: true, name: true, club: true, mood: true },
      })
    : []
  return provisionalBoards(edition, round, votes, Date.now())
}
export async function buildProvisional(week: number) {
  if (!Number.isSafeInteger(week) || week < 1 || week > 38) return null
  const hit = provisionalMemo.get(week)
  if (hit && hit.until > Date.now()) return hit.value
  const value = await computeProvisional(week).catch(() => null)
  provisionalMemo.set(week, { until: Date.now() + 60000, value })
  return value
}
