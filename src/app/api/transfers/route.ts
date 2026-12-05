import { NextRequest, NextResponse } from 'next/server'
import { listSnapshots } from '@/lib/transfer-pulse/snapshot'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { setCorsHeaders, handleOptions } from '@/lib/cors'
import {
  isTransferDataStale,
  maybeStartBackgroundRefresh,
} from '@/lib/transfer-pulse/auto-refresh'

export const dynamic = 'force-dynamic'

export async function OPTIONS(request: Request) {
  return handleOptions(request)
}

export async function GET(request: NextRequest) {
  // Rate limit: 20 requests / minute / IP
  const ip = getClientIp(request)
  const rl = rateLimit(`transfers:list:${ip}`, 20, 60_000)
  if (!rl.ok) {
    const res = NextResponse.json(
      { error: 'Rate limited', resetAt: rl.resetAt },
      { status: 429 },
    )
    setCorsHeaders(res, request)
    return res
  }

  // ── Auto-refresh backstop ────────────────────────────────────────────────
  // If the data is stale (>30 min since the newest active saga was updated),
  // kick off a NON-BLOCKING background refresh. We deliberately do NOT await
  // this — the response returns immediately with the current data. The
  // refresh happens for the NEXT request to see. Single-flight guarded +
  // fully try/catch-wrapped inside the helper, so a refresh failure can never
  // break the GET response.
  try {
    const stale = await isTransferDataStale()
    if (
      stale &&
      (request.nextUrl.searchParams.get('status') ?? 'active') === 'active'
    )
      maybeStartBackgroundRefresh()
  } catch {
    // Defensive: staleness check itself failed — swallow and proceed.
  }

  try {
    const url = new URL(request.url)
    const statusParam = url.searchParams.get('status') || 'active'
    const limit = Math.min(
      50,
      Math.max(1, parseInt(url.searchParams.get('limit') || '30', 10)),
    )

    const data = await listSnapshots(
      statusParam,
      Number.isFinite(limit) ? limit : 30,
    )
    const res = NextResponse.json(data)
    setCorsHeaders(res, request)
    return res
  } catch (err) {
    console.error('[api/transfers] GET error:', err)
    const res = NextResponse.json(
      { error: 'Failed to load transfer sagas' },
      { status: 500 },
    )
    setCorsHeaders(res, request)
    return res
  }
}
