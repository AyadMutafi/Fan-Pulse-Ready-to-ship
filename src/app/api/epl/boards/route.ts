import { NextResponse, type NextRequest } from 'next/server'
import { getDb } from '@/lib/db'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { getLatestMatchweek } from '@/lib/totw-generator'
import { buildProvisional, readLock } from '@/lib/week-lock'
import { BOARD_POLICY, buildTopBoards, type TopBoards } from '@/lib/scoring'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  if (!rateLimit('epl-boards:' + getClientIp(request), 20, 60_000).ok)
    return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': '60' } })
  const params = new URL(request.url).searchParams
  const requested = Number(params.get('matchweek') ?? 0)
  if (!Number.isInteger(requested) || requested < 0 || requested > 38)
    return NextResponse.json({ error: 'Invalid matchweek' }, { status: 400 })
  try {
    const latest = await readLock(0)
    const latestFanWeek = latest?.matchweek ?? 0
    const matchweek =
      params.get('latest') === '1' || !requested
        ? latestFanWeek || (await getLatestMatchweek(getDb()))
        : requested
    const lock = matchweek === latestFanWeek ? latest : await readLock(matchweek)
    // Same living-layer precedence as the XI route: the locked pool wins; the
    // provisional pool keeps the boards alive until the Day+1 freeze.
    const live = lock ? null : await buildProvisional(matchweek)
    const pool = lock?.pool ?? live?.pool ?? []
    const boards: TopBoards = buildTopBoards(pool)
    return NextResponse.json(
      {
        matchweek,
        provisional: !lock && !!live,
        publishedAt: lock?.lockedAt ?? null,
        awaiting: pool.length === 0,
        ...boards,
        policy: BOARD_POLICY,
      },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=60' } },
    )
  } catch {
    return NextResponse.json({ error: 'Weekly fan reactions are unavailable' }, { status: 503 })
  }
}
