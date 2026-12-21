/**
 * GET /api/epl/totw
 *
 * Returns the Team of the Week (or Flops of the Week) for a matchweek.
 * If a published TOTW exists in the DB, returns it. Otherwise, generates it
 * on-the-fly from LeaguePlayer + LeagueMatch data.
 *
 *   ?matchweek=1   → specific matchweek (default: latest completed)
 *   ?latest=1    → highest available week; skips empty weeks (initial visit)
 *   ?type=totw     → "totw" (default) or "flops"
 *
 * Rate-limit: 20 req/min/IP.
 *
 * ANTI-HALLUCINATION: when no completed matches exist for the matchweek
 * (pre-season, or matchweek not yet played), returns { hasMatchData: false }
 * — the UI MUST render an honest empty state. We NEVER fabricate a TOTW XI.
 */

import { NextResponse, type NextRequest } from 'next/server'
import { ballotSeason } from '@/lib/player-ballot'
import { voteDb } from '@/lib/vote-store'
import { communityReaction } from '@/lib/weekly-reactions'
import { getDb } from '@/lib/db'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { generateTOTW, getLatestMatchweek } from '@/lib/totw-generator'
import { clubDiscussions } from '@/lib/epl-discussions'
import { formatClubResults, getClubResults } from '@/lib/totw-fixture-results'

import { publishedEplWeeks, weeklyXI } from '@/lib/epl-weekly-editions'

export const runtime = 'nodejs'
export const revalidate = 300 // 5-minute ISR cache

export async function GET(request: NextRequest) {
  const ip = getClientIp(request)
  const rl = rateLimit(`epl-totw:${ip}`, 20, 60_000)
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many requests — please slow down' },
      {
        status: 429,
        headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) },
      },
    )
  }

  const { searchParams } = new URL(request.url)
  const rawMatchweek = Number(searchParams.get('matchweek') ?? '0')
  const type = (searchParams.get('type') ?? 'totw') as 'totw' | 'flops'

  try {
    let matchweek = rawMatchweek
    if (searchParams.get('latest') === '1' || !matchweek || matchweek < 1) {
      matchweek = await getLatestMatchweek(getDb())
      if (searchParams.get('latest') === '1') {
        const published = await getDb().teamOfTheWeek.findFirst({
          where: { league: 'EPL', season: '2026-27', type, players: { some: {} } },
          orderBy: { matchweek: 'desc' },
          select: { matchweek: true },
        })
        matchweek = Math.max(matchweek, published?.matchweek ?? 0, ...publishedEplWeeks.map(week => week.matchweek))
      }
    }

    // If no completed matches exist, return honest empty state
    if (matchweek === 0) {
      return NextResponse.json(
        {
          totw: null,
          matchweek: 0,
          type,
          hasMatchData: false,
          message: 'Syncing EPL match data — Team of the Week appears after Matchweek 1 finishes.',
        },
        {
          headers: {
            'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
          },
        },
      )
    }

    let payload = await loadMatchweek(matchweek, type)
    // Only latest discovery skips empty weeks. Explicit history requests stay put.
    while (searchParams.get('latest') === '1' && !payload.hasMatchData && matchweek > 1) {
      payload = await loadMatchweek(--matchweek, type)
    }
    const team = payload.totw
    if (team && team.players.some(p => p.sentiment === null)) {
      try {
        const rows = await voteDb().playerBallot.groupBy({
          where: { season: ballotSeason, week: matchweek, club: { in: team.players.map(p => p.teamCode) } },
          by: ['fixture', 'player', 'club', 'name', 'mood'],
          _count: { _all: true },
        })
        // Keep community ballots separate from the reviewed social sample.
        const players = team.players.map(p => p.sentiment === null
          ? { ...p, community: communityReaction(rows, p.teamCode, p.playerName) } : p)
        return NextResponse.json({ ...payload, totw: { ...team, players } }, {
          headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=60' },
        })
      } catch {
        console.warn('[api/epl/totw] Community ratings unavailable')
      }
    }
    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
    })
  } catch (err) {
    console.error('[api/epl/totw] Error:', err)
    return NextResponse.json(
      {
        totw: null,
        matchweek: 0,
        type,
        hasMatchData: false,
        error: 'TOTW temporarily unavailable',
      },
      { status: 200 },
    )
  }
}

async function loadMatchweek(matchweek: number, type: 'totw' | 'flops') {
  const edition = publishedEplWeeks.find(week => week.matchweek === matchweek)
  if (edition && weeklyXI(edition, type).length) {
    const players = weeklyXI(edition, type)
    return {
      totw: { formation: '4-3-3', matchweek, type, players, publishedAt: edition.publishedAt },
      matchweek, type, hasMatchData: true,
    }
  }
  // Check for a published TOTW in the DB
  const published = await getDb().teamOfTheWeek.findFirst({
    where: {
      league: 'EPL',
      season: '2026-27',
      matchweek,
      type,
    },
    include: { players: true },
  })

  if (published && published.players.length > 0) {
    // Older snapshots can contain season totals presented as individual match events.
    const fixtures = await getDb().leagueMatch.findMany({
      where: { league: 'EPL', season: '2026-27', matchweek, status: 'completed' },
      orderBy: [{ kickoffAt: 'asc' }, { id: 'asc' }],
      select: { kickoffAt: true, homeTeamCode: true, awayTeamCode: true, homeScore: true, awayScore: true },
    })
    const clubResults = getClubResults(fixtures)
    return {
      totw: {
        id: published.id,
        formation: published.formation,
        matchweek: published.matchweek,
        type: published.type,
        publishedAt: published.publishedAt,
        players: published.players
          .sort((a, b) => a.order - b.order)
          .map((p) => ({
            playerName: p.playerName,
            teamCode: p.teamCode,
            position: p.position,
            pulseScore: null,
            sentiment: null,
            discussions: clubDiscussions(fixtures, p.teamCode),
            matchInfo: formatClubResults(clubResults.get(p.teamCode)),
            photoUrl: p.photoUrl,
            order: p.order,
            trend: (p as { trend?: string }).trend ?? 'stable',
          })),
      },
      matchweek,
      type,
      hasMatchData: true,
    }
  }

  // No published TOTW — generate on-the-fly
  const generated = await generateTOTW(getDb(), matchweek, type)

  return {
    totw: generated.hasMatchData
      ? {
          formation: generated.formation,
          matchweek: generated.matchweek,
          type: generated.type,
          // Current selection inputs have no auditable, matchweek-level fan sample.
          players: generated.players.map(player => ({ ...player, pulseScore: null, sentiment: null })),
          publishedAt: null, // generated, not published
        }
      : null,
    matchweek,
    type,
    hasMatchData: generated.hasMatchData,
    message: generated.hasMatchData
      ? undefined
      : 'Syncing EPL match data — Team of the Week appears after Matchweek 1 finishes.',
  }
}
