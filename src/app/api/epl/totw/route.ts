import { NextResponse, type NextRequest } from 'next/server'
import { getDb } from '@/lib/db'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { getLatestMatchweek } from '@/lib/totw-generator'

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
        headers: {
          'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
        },
      },
    )
  }

  const { searchParams } = new URL(request.url)
  const rawMatchweek = Number(searchParams.get('matchweek') ?? '0')
  const type = (searchParams.get('type') ?? 'totw') as 'totw' | 'flops'

  try {
    let matchweek = rawMatchweek
    if (!matchweek || matchweek < 1) {
      matchweek = await getLatestMatchweek(getDb())
    }

    // Historical selections have no A1 player-week manifest.
    return NextResponse.json({
      totw: null,
      matchweek,
      type,
      hasMatchData: matchweek > 0,
      message: 'Awaiting enough fan reactions',
    })
  } catch {
    return NextResponse.json(
      { totw: null, hasMatchData: null, error: 'Weekly XI unavailable' },
      { status: 503 },
    )
  }
}
