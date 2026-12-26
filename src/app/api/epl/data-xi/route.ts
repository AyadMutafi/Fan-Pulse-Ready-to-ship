import { NextResponse, type NextRequest } from 'next/server'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { buildProvisional, readLock } from '@/lib/week-lock'
import { selectDataXI } from '@/lib/or/selector'
import { explainSelection } from '@/lib/or/explain'
import { getDb } from '@/lib/db'
import { getLatestMatchweek } from '@/lib/totw-generator'
import { WEIGHT_RULE } from '@/lib/or/composite'

// Data XI (beta): ILP-selected best and flop boards computed read-only from
// the frozen WeeklyLock pool, or from the living-layer provisional pool
// before the Day+1 freeze. No writes, no red-line file imports beyond the
// existing public read functions. See docs/specs/layer-plan-v2-data-xi.md.
export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  if (!rateLimit('epl-data-xi:' + getClientIp(request), 20, 60_000).ok)
    return NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': '60' } })
  const params = new URL(request.url).searchParams
  const side = params.get('side') === 'flop' ? 'flop' : 'best'
  const requested = Number(params.get('matchweek') ?? 0)
  if (!Number.isInteger(requested) || requested < 0 || requested > 38)
    return NextResponse.json({ error: 'Invalid selection' }, { status: 400 })
  const headers = { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=60' }
  try {
    const latest = await readLock(0)
    const latestFanWeek = latest?.matchweek ?? 0
    const matchweek =
      params.get('latest') === '1' || !requested
        ? latestFanWeek || (await getLatestMatchweek(getDb()))
        : requested
    if (!matchweek)
      return NextResponse.json(
        { dataXI: null, explanation: null, matchweek, latestFanWeek, source: null },
        { headers },
      )
    const lock = matchweek === latestFanWeek ? latest : await readLock(matchweek)
    let pool = lock?.pool?.length ? lock.pool : null
    let provisional = false
    let source: 'locked' | 'provisional' | null = pool ? 'locked' : null
    // Living layer: before the Day+1 freeze the board stays alive and is
    // labelled provisional. Read-only computation, never a lock write.
    if (!lock) {
      const live = await buildProvisional(matchweek)
      if (live?.pool?.length) {
        pool = live.pool
        provisional = true
        source = 'provisional'
      }
    }
    if (!pool)
      return NextResponse.json(
        { dataXI: null, explanation: null, matchweek, latestFanWeek, source: null },
        { headers },
      )
    const selection = selectDataXI(pool, { side })
    if (!selection)
      return NextResponse.json(
        {
          dataXI: null,
          explanation: null,
          matchweek,
          latestFanWeek,
          provisional,
          source,
          reason:
            side === 'flop'
              ? 'Awaiting verified reactions'
              : 'No complete XI meets the formation and club limits',
        },
        { headers },
      )
    return NextResponse.json(
      {
        dataXI: selection,
        explanation: explainSelection(pool, selection, WEIGHT_RULE),
        matchweek,
        latestFanWeek,
        provisional,
        source,
      },
      { headers },
    )
  } catch {
    return NextResponse.json({ error: 'Data XI is unavailable' }, { status: 503 })
  }
}
