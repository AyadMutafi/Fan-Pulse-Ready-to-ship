import { NextResponse, type NextRequest } from 'next/server'
import { getDb } from '@/lib/db'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { boardHistory } from '@/lib/board-history'
import { matchDiscussion } from '@/lib/epl-discussions'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  if (!rateLimit('epl-totw:' + getClientIp(request), 20, 60_000).ok)
    return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': '60' } })
  const params = new URL(request.url).searchParams
  const type = params.get('type') ?? 'totw'
  const requested = Number(params.get('matchweek') ?? 0)
  if (!['flops', 'totw'].includes(type) || !Number.isInteger(requested) || requested < 0 || requested > 38)
    return NextResponse.json({ error: 'Invalid selection' }, { status: 400 })
  try {
    const { lock, live, history, matchweek } = await boardHistory(
      params.get('latest') === '1' ? 0 : requested, type === 'flops' ? 'flops' : 'totw')
    const latestFanWeek = history.available[0] ?? 0
    const lockedPlayers = type === 'flops' ? lock?.flops : lock?.totw
    const livePlayers = live ? (type === 'flops' ? live.flops : live.totw) : undefined
    const totw =
      lockedPlayers?.length === 11
        ? { players: lockedPlayers, matchweek, type, formation: '4-3-3', publishedAt: lock?.lockedAt }
        : livePlayers?.length === 11
          ? {
              players: livePlayers,
              matchweek,
              type,
              formation: '4-3-3',
              publishedAt: live?.computedAt ?? null,
              provisional: true,
            }
          : null
    const matches =
      (!lock || 'recovered' in lock) && !live && !totw && matchweek
        ? await getDb().leagueMatch.findMany({
            where: { league: 'EPL', season: '2026-27', matchweek, status: 'completed' },
            select: { kickoffAt: true, homeTeamCode: true, awayTeamCode: true },
            orderBy: { kickoffAt: 'desc' },
          })
        : []
    const discussions = matches.flatMap(({ kickoffAt, homeTeamCode: home, awayTeamCode: away }) => {
      const post = matchDiscussion(kickoffAt.toISOString(), home, away)
      return post ? [{ home, away, ...post }] : []
    })
    return NextResponse.json(
      {
        totw,
        matchweek,
        latestFanWeek, history,
        type,
        provisional: !lock && !!live,
        hasMatchData: !!lock || !!live || matches.length > 0,
        discussions,
      },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=60' } },
    )
  } catch {
    return NextResponse.json({ error: 'Weekly fan reactions are unavailable' }, { status: 503 })
  }
}
