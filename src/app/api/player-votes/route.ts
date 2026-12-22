import { deadline } from '@/lib/day-one'
import { readLock, rounds, storedRound } from '@/lib/week-lock'
import { voteDb } from '@/lib/vote-store'
import { createHash, randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { fetchBootstrap, fetchFixtures, resolveTeamCodes } from '@/lib/fpl-api'
import { appearanceMinutes, fixtureSquad, ballotSeason as season, isChoice } from '@/lib/player-ballot'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import { fixtureResult } from '@/lib/fixture-result'

export const runtime = 'nodejs'
const cookie = 'fp-player-ballot'
const headers = { 'Cache-Control': 'private, no-store' }
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers })
const problem = (error: string, status: number) => reply({ error }, status)

// Existing SQLite deployments skip schema creation on restart. Add only this table.
let ready: Promise<number> | undefined
function storage() {
  return ready ??= db.$executeRaw`CREATE TABLE IF NOT EXISTS "PlayerBallot" (
    "season" TEXT NOT NULL, "fixture" INTEGER NOT NULL, "player" INTEGER NOT NULL,
    "voter" TEXT NOT NULL, "week" INTEGER NOT NULL, "club" TEXT NOT NULL,
    "name" TEXT NOT NULL, "mood" TEXT NOT NULL, "kickoff" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" DATETIME NOT NULL,
    PRIMARY KEY ("season","fixture","player","voter")
  )`.catch(error => { ready = undefined; throw error })
}

const cache = new Map<number, { until: number; rows: unknown[] }>()
async function appearances(week: number) {
  const hit = cache.get(week)
  if (hit && hit.until > Date.now()) return hit.rows
  const res = await fetch(`https://fantasy.premierleague.com/api/event/${week}/live/`, {
    signal: AbortSignal.timeout(6000), cache: 'no-store',
  })
  if (!res.ok) throw Error('Lineups unavailable')
  const data = await res.json()
  if (!Array.isArray(data?.elements)) throw Error('Missing appearances')
  cache.set(week, { until: Date.now() + 300000, rows: data.elements })
  return data.elements
}

async function handle(req: NextRequest, write: boolean) {
  try {
    const limit = rateLimit('player-ballot:' + write + ':' + getClientIp(req), write ? 40 : 60, 60000)
    if (!limit.ok) {
      const res = problem('Please slow down', 429)
      res.headers.set('Retry-After', String(Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000))))
      return res
    }
    if (write && (req.headers.get('x-fanpulse-ballot') !== '1' ||
        !req.headers.get('content-type')?.startsWith('application/json') ||
        req.headers.get('sec-fetch-site') === 'cross-site')) return problem('Invalid request', 403)
    const body = write ? await req.json().catch(() => null) : null
    const fixture = write ? body?.fixture : Number(req.nextUrl.searchParams.get('fixture'))
    if (!Number.isSafeInteger(fixture) || fixture < 1 ||
        (write && (!Number.isSafeInteger(body.player) || !isChoice(body.mood)))) return problem('Invalid ballot', 400)

    const summary = !write && req.nextUrl.searchParams.get('summary') === '1'
    const session = req.cookies.get(cookie)?.value
    const valid = session && /^[a-f0-9-]{36}$/.test(session)
    if (write && !valid) return problem('Reopen the ballot to continue', 401)
    const [matches, roster] = await Promise.all([fetchFixtures(300000), fetchBootstrap()])
    if (!matches || !roster) return problem('Fixture verification unavailable', 503)
    const match = matches.find(m => m.id === fixture)
    const result = match && fixtureResult(match)
    const kickoff = Date.parse(match?.kickoff_time ?? '')
    if (!match || !match.event || !Number.isInteger(match.event) || match.event < 1 || match.event > 38 ||
        !result || !(kickoff >= Date.UTC(2026,6,1) && kickoff < Date.UTC(2027,6,1) && kickoff <= Date.now()))
      return problem('A 2026/27 full-time result is required', 409)
    const week = match.event
    const round = rounds().find(r => r.week === week) ?? await storedRound(week)
    const locked = await readLock(week)
    const cutoff = locked?.due ?? (round && deadline(round, matches))
    const closesAt = cutoff ? new Date(cutoff) : null
    const open = !locked && (!cutoff || Date.now() < cutoff)
    if (write && !open) return problem('Ballot closed', 410)
    const teams = resolveTeamCodes(roster.teams)
    const minutes = appearanceMinutes(await appearances(week), fixture)
    const sides = [match.team_h, match.team_a]
    // One tested predicate owns the whole roster: fixture-scoped minutes and
    // two-side membership only (see fixtureSquad in player-ballot.ts).
    const players = fixtureSquad(roster.elements, teams, minutes, match.team_h, match.team_a)
    // The 503 guard stays genuinely reachable: club-code collisions (two FPL
    // ids resolving to one code) or a side missing from the live feed both
    // reject the panel instead of serving a half roster.
    if (new Set(players.map(p => p.club)).size !== 2 || !sides.every(id => players.some(p => p.team === id)))
      return problem('Lineups unavailable', 503)
    const ballots = voteDb()
    if (ballots === db) await storage()
    const meta = { season, fixture, week, provisional: !locked, kickoff: new Date(kickoff), closesAt, open }
    if (summary) {
      const grouped = await ballots.playerBallot.groupBy({
        where: { season, fixture }, by: ['player','mood'], _count: { _all: true },
      })
      return reply({ ...meta, source: 'FanPulse browser ballots', reviewed: false,
        players: players.map(p => {
          const rows = grouped.filter(r => r.player === p.id && isChoice(r.mood))
          const ballots = rows.reduce((n,r) => n+r._count._all,0)
          return { ...p, ballots, distribution: ballots >= 20 ?
            Object.fromEntries(rows.map(r => [r.mood,r._count._all])) : null }
        }),
      })
    }

    const id = valid ? session : randomUUID()
    const voter = createHash('sha256').update([season,fixture,id].join(':')).digest('hex')
    if (write) {
      if (!meta.open || (cutoff && Date.now() >= cutoff)) return problem('Ballot closed', 410)
      const selected = players.find(p => p.id === body.player)
      if (!selected) return problem('No confirmed appearance', 422)
      const key = { season, fixture, player: selected.id, voter }
      const saved = await ballots.playerBallot.upsert({
        where: { season_fixture_player_voter: key },
        create: { ...key, week, club: selected.club, name: selected.name, kickoff: meta.kickoff, mood: body.mood },
        update: { mood: body.mood },
        select: { fixture: true, player: true, mood: true },
      })
      return reply(saved)
    }
    const mine = await ballots.playerBallot.findMany({ where: { season,fixture,voter }, select: {player:true,mood:true} })
    const res = reply({ ...meta, players: players.map(p => ({ ...p, mine: mine.find(r => r.player === p.id)?.mood ?? null })) })
    if (!valid) res.cookies.set(cookie,id,{httpOnly:true,secure:process.env.NODE_ENV === 'production',
      sameSite:'lax',path:'/api/player-votes',maxAge:14*86400})
    return res
  } catch {
    return problem('Player voting temporarily unavailable', 503)
  }
}

export const GET = (req: NextRequest) => handle(req,false)
export const POST = (req: NextRequest) => handle(req,true)
