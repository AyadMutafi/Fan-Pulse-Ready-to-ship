import { voteDb } from './vote-store'
import { ballotSeason } from './player-ballot'
import { type LockInfo, pipelineReport, summary } from './pipeline-report'
import { fetchFixtures, cachedFixtures } from './fpl-api'
import { rounds, lastSocialAttempt } from './week-lock'
import type { Round } from './day-one'

// No migrations, provider scans, post payloads or per-week Turso queries on probes.
async function state() {
  const db = voteDb()
  const tables = await db.$queryRaw<{ name: string }[]>`SELECT name FROM sqlite_master
    WHERE type='table' AND name IN ('WeeklyTiming','WeeklyLock')`
  const [rows, timing] = await Promise.all([
    tables.some((t) => t.name === 'WeeklyLock')
      ? db.$queryRaw<LockInfo[]>`SELECT week,
      json_extract(payload,'$.due') AS due, json_extract(payload,'$.source') AS source,
      json_array_length(payload,'$.pool') AS players FROM WeeklyLock WHERE season=${ballotSeason}`
      : [],
    tables.some((t) => t.name === 'WeeklyTiming')
      ? db.$queryRaw<{ payload: string }[]>`SELECT payload
      FROM WeeklyTiming WHERE season=${ballotSeason}`
      : [],
  ])
  const locks = rows.map((r) => ({
    week: Number(r.week),
    due: Number(r.due),
    players: Number(r.players),
    source: r.source,
  }))
  const stored: Round[] = timing.map((r) => JSON.parse(r.payload))
  return { locks, stored }
}

export async function healthSummary() {
  const { locks, stored } = await state()
  return summary(locks, stored, cachedFixtures(), Date.now())
}

export async function adminPipeline() {
  const [{ locks, stored }, games] = await Promise.all([state(), fetchFixtures(60000)])
  const manual = rounds()
  return pipelineReport(
    locks,
    [...manual, ...stored.filter((r) => !manual.some((m) => m.week === r.week))],
    games ?? cachedFixtures(),
    process.env,
    Date.now(),
    lastSocialAttempt,
  )
}
