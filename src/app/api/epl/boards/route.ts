import { NextResponse, type NextRequest } from 'next/server'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { boardHistory } from '@/lib/board-history'
import { weeklyChoices } from '@/lib/participation'
import { homeBoards } from '@/lib/home-boards'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  if (!rateLimit('epl-boards:' + getClientIp(request), 20, 60_000).ok)
    return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': '60' } })
  const params = new URL(request.url).searchParams
  const requested = Number(params.get('matchweek') ?? 0)
  if (!Number.isInteger(requested) || requested < 0 || requested > 38)
    return NextResponse.json({ error: 'Invalid matchweek' }, { status: 400 })
  try {
    const { lock, live, history, season, pulse, matchweek } = await boardHistory(
      params.get('latest') === '1' ? 0 : requested, 'top')
    const pool = lock?.pool ?? live?.pool ?? []
    const boards = homeBoards(pool)
    return NextResponse.json(
      {
        matchweek, history, season, pulse,
        provisional: !lock && !!live,
        publishedAt: lock?.lockedAt ?? null,
        awaiting: pool.length === 0,
        ...boards, choices: pool.length >= 5 ? weeklyChoices(pool) : [],
      },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=60' } },
    )
  } catch {
    return NextResponse.json({ error: 'Weekly fan reactions are unavailable' }, { status: 503 })
  }
}
