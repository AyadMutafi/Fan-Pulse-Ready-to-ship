import globalAudit from '../../docs/research/global-coverage-2026-12-31.json'
import { approvedWeek18 } from './approved-week'
import { pipelineStatus, defaultWeek } from './week-status'
import receipts from './scan-receipts.json'
import { fixtureSchedule } from './epl-fixtures'
import { startedWeek, boardCalendar } from './board-calendar'
import recovered from './recovered-weeks.json'
import { replayHistory } from './history-replay'
import type { FanEdition } from './fan-xi'
import type { Round } from './day-one'
import { readLock, buildProvisional } from './week-lock'
import { ballotSeason } from './player-ballot'
import { publishedFanWeeks } from './published-fan-weeks'
import { getLatestMatchweek } from './totw-generator'
import { getDb } from './db'
import { voteDb } from './vote-store'
import { completeFanXI } from './totw-view'
import { globalPulse } from './global-pulse'
import shortlist from './competition-leaders.json'
import reviewed from './global-reviewed.json'
import { seasonRanking } from './season-ranking'
import archive from './epl-match-ratings-mw15.json'

type Locked = NonNullable<Awaited<ReturnType<typeof readLock>>>
type Live = NonNullable<Awaited<ReturnType<typeof buildProvisional>>>

// One season read instead of a request per matchweek from each browser.
// readLock also initializes the season table on a new installation.
export async function boardHistory(requested: number, type: 'top' | 'totw' | 'flops') {
  const [latest, completed, schedule] = await Promise.all([readLock(0), getLatestMatchweek(getDb()), fixtureSchedule()])
  const results = new Map<number, Locked | Live | NonNullable<ReturnType<typeof replayHistory>>>()
  if (latest) {
    results.set(latest.matchweek, latest)
    const older = await voteDb().$queryRaw<{payload:string}[]>`SELECT payload FROM WeeklyLock
      WHERE season=${ballotSeason} AND week < ${latest.matchweek}`
    for (const row of older) {
      const lock: Locked = JSON.parse(row.payload)
      results.set(lock.matchweek, lock)
    }
  }
  for (const {matchweek} of publishedFanWeeks) {
    if (results.has(matchweek)) continue
    const live = await buildProvisional(matchweek)
    if (live) results.set(matchweek,live)
  }
  const coverage: Record<number,number> = {}
  if (!results.has(18)) {
    const approved=await approvedWeek18()
    if (approved?.result) results.set(18,approved.result)
    else if(approved?.eligible) coverage[18]=approved.eligible
  }
  for (const {edition,round} of recovered as unknown as {edition:FanEdition;round:Round}[]) {
    if (results.has(round.week)) continue
    const replay = replayHistory(edition,round)
    if (!replay) continue
    coverage[round.week] = replay.sources.length
    results.set(round.week,replay)
  }
  const rounds = [...results.values()].sort((a,b) => b.matchweek-a.matchweek)
  const available = rounds.filter(r => type === 'top' ? r.pool?.length : completeFanXI(r[type] ?? []))
    .map(r => r.matchweek)
  // A verified finish or a collected candidate is also a record of a past
  // round during a fixture feed outage. It cannot create a ranked result.
  const scans: Record<number, import('./week-status').Receipt> = receipts.season === ballotSeason ? receipts.weeks : {}
  const recorded = Object.entries(scans).filter(([,r]) =>
    r.finishedAt || r.candidates).map(([w])=>Number(w))
  const { lastWeek, matchweek: calendarWeek } = boardCalendar(requested, completed,
    startedWeek(schedule, ballotSeason, Date.now()), [...recorded, ...rounds.map(r=>r.matchweek)])
  const matchweek = type === 'top' ? defaultWeek(requested, lastWeek, available) : calendarWeek
  const result = results.get(matchweek)
  const lock = result && 'lockedAt' in result ? result : null
  const live = result && 'computedAt' in result ? result : null
  const matches = available.includes(matchweek) ? [] : archive.players.flatMap(player =>
    player.matches.filter(m => m.week === matchweek && m.minutes > 0 && m.url?.startsWith('https://'))
      .map(m => ({name:player.name, club:player.club, opponent:m.opponent, url:m.url})))
  const sources = result && 'sources' in result ? result.sources : []
  // Public diagnostics only. The global discovery audit and EPL scans have
  // separate scopes. Missing metrics stay null, including the Global scan time.
  const global = type === 'top' && !requested ? globalPulse(shortlist,reviewed) : undefined
  const globalEvidence = global ? {
    candidates:global.asOf===globalAudit.asOf ? globalAudit.checked : null,
    originals:null, anchors:null, lastSuccessfulScan:null, verifiedPlayers:global.covered,
  } : undefined
  const status = pipelineStatus({lastWeek,available,coverage}, schedule,scans, Date.now())
  const pipeline = {...status, global:globalEvidence, weeks:status.weeks.map(row=>{
    const size=results.get(row.week)?.pool?.length
    return size ? {...row,verifiedPlayers:size} : row
  })}
  const history = { lastWeek, available, matches, coverage, sources, weeks:pipeline.weeks }
  const pools = rounds.map(r => ({
    matchweek:r.matchweek, provisional:'computedAt' in r, pool:r.pool ?? [],
  }))
  const season = type === 'top' ? seasonRanking(pools, requested || lastWeek) : undefined
  const pulse = global ? {...global,evidence:globalEvidence} : undefined
  return { pipeline, lock, live, history, season, pulse, matchweek }
}
export type BoardHistory = Awaited<ReturnType<typeof boardHistory>>['history']
