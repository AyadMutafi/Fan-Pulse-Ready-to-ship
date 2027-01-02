import receipts from './scan-receipts.json' with { type: 'json' }
import { ballotSeason } from './player-ballot.ts'
import { publishedFanWeeks } from './published-fan-weeks.ts'
import { day, deadline, type Round } from './day-one.ts'
import { redditEnabled, xLimit } from './social-week.ts'
import { inspectExport } from './reviewed-export.ts'
import type { Receipt } from './week-status.ts'

export type LockInfo = { week: number; due: number; source: string | null; players: number }
type Fixtures = Parameters<typeof deadline>[1]
type Env = Record<string, string | undefined>
const scans: Record<number, Receipt> = receipts.season === ballotSeason ? receipts.weeks : {}
const curated = new Set(publishedFanWeeks.map((w) => w.matchweek))
const iso = (ms: number) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null)
function finish(round: Round) {
  return Math.max(...Object.values(round.finishes).map((t) => Date.parse(t)))
}

export function summary(locks: LockInfo[], rounds: Round[], games: Fixtures, now: number) {
  const finished = new Set<number>()
  for (const [key, r] of Object.entries(scans))
    if (Date.parse(r.finishedAt ?? '') <= now) finished.add(Number(key))
  for (const r of rounds) if (finish(r) <= now) finished.add(r.week)
  for (const row of locks) finished.add(row.week)
  for (const w of new Set(games.map((g) => g.event))) {
    if (w && games.filter((g) => g.event === w).every((g) => g.finished)) finished.add(w)
  }
  const latestLockedWeek = Math.max(0, ...locks.map((l) => l.week)) || null
  const latestPublishedFanWeek =
    Math.max(0, ...curated, ...locks.filter((l) => l.players > 0).map((l) => l.week)) || null
  return {
    latestPublishedFanWeek,
    latestLockedWeek,
    newestFinishedWeek: Math.max(0, ...finished) || null,
    staleWeeks: [...finished].filter((w) => w > (latestPublishedFanWeek ?? 0)).sort((a, b) => a - b),
  }
}

export function blockedBy(s: {
  lock: boolean
  curated: boolean
  promoted: boolean
  timed: boolean
  due: boolean
  automated: boolean
  evidence: boolean
  reviewConfigured: boolean
}) {
  if (s.lock) return 'LOCKED'
  if (!s.due) return 'NOT_DUE'
  if (!s.timed) return 'NO_TOKEN'
  if (s.curated || s.promoted) return 'PUBLISHED'
  if (s.evidence) return 'EVIDENCE_BELOW_BAR'
  if (s.automated) return 'NO_EVIDENCE'
  return s.reviewConfigured ? 'NO_CURATED_EDITION' : 'NOT_AUTOMATED'
}

export async function pipelineReport(
  locks: LockInfo[],
  rounds: Round[],
  games: Fixtures,
  env: Env,
  now: number,
  attemptFor?: (week: number) => { retryAt: number; candidates: number } | undefined,
) {
  const gates = {
    SPORTMONKS_API_TOKEN: !!env.SPORTMONKS_API_TOKEN?.trim(),
    EPL_REVIEWED_ROUNDS: !!env.EPL_REVIEWED_ROUNDS?.trim(),
    REDDIT_APPROVED: env.REDDIT_APPROVED === '1',
    FANPULSE_X_MONTHLY_POSTS: Number(env.FANPULSE_X_MONTHLY_POSTS) >= 10,
    FANPULSE_AUTO_MW18: env.FANPULSE_AUTO_MW18 === '1',
    FP_REVIEWED_DIR: !!env.FP_REVIEWED_DIR,
    redditEnabled: redditEnabled(env),
    xEnabled: xLimit(env) > 0,
  }
  const last = Math.max(
    summary(locks, rounds, games, now).newestFinishedWeek ?? 0,
    ...curated,
    ...games.filter((g) => Date.parse(g.kickoff_time ?? '') <= now).map((g) => g.event ?? 0),
  )
  const weeks = await Promise.all(
    Array.from({ length: Math.min(last, 6) }, async (_, i) => {
      const week = last - i
      const r = scans[week]
      const lock = locks.find((l) => l.week === week)
      const round = rounds.find((t) => t.week === week)
      const verified = round && deadline(round, games)
      const end = lock
        ? lock.due - day
        : verified
          ? verified - day
          : round && !games.length
            ? finish(round)
            : Date.parse(r?.finishedAt ?? '')
      const finished =
        end <= now ||
        (games.some((g) => g.event === week) &&
          games.filter((g) => g.event === week).every((g) => g.finished))
      const cutoff = end + day
      const manual = curated.has(week)
      const check =
        !lock && !manual && round && verified && env.FP_REVIEWED_DIR
          ? await inspectExport(round, verified, env.FP_REVIEWED_DIR)
          : null
      const ready = check?.edition
      const promoted = lock?.source === 'reviewed' || lock?.source === 'social' || !!ready
      const attempt = lock ? undefined : attemptFor?.(week)
      const automated = gates.redditEnabled || gates.xEnabled
      const socialWindowClosed = automated && now > cutoff + day
      const timed = gates.SPORTMONKS_API_TOKEN || !!(round && gates.EPL_REVIEWED_ROUNDS)
      return {
        week,
        finishedAt: iso(end),
        originals: r?.originals ?? null,
        anchors: r?.anchors ?? null,
        curated: manual,
        promoted,
        promotedPlayers: promoted ? (lock?.players ?? ready?.players.length ?? 0) : 0,
        exportState: check?.state ?? null,
        lock: !!lock,
        deadline: iso(cutoff),
        socialCandidates: attempt?.candidates ?? null,
        socialRetryAt: attempt && !socialWindowClosed && attempt.retryAt > now ? iso(attempt.retryAt) : null,
        socialWindowClosed,
        timingVerified: !!lock || !!verified,
        source: lock?.source ?? null,
        blockedBy: blockedBy({
          lock: !!lock,
          curated: manual,
          promoted,
          timed,
          due: finished && !(cutoff > now) && (!timed || !!verified),
          automated,
          evidence: !!(
            attempt?.candidates ||
            r?.originals ||
            r?.candidates ||
            (check && check.state !== 'missing')
          ),
          reviewConfigured: gates.FP_REVIEWED_DIR,
        }),
      }
    }),
  )
  return { season: ballotSeason, gates, weeks }
}
