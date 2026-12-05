/**
 * GET /api/transfers/[id] — full saga detail: all Tier 1 sources, all fan
 * posts, and the 7-day sentiment timeline.
 *
 * Public, read-only, rate-limited (20 req/min/IP).
 */
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { setCorsHeaders, handleOptions } from '@/lib/cors'
import { readSnapshot, loadSnapshot } from '@/lib/transfer-pulse/snapshot'

export const dynamic = 'force-dynamic'

export async function OPTIONS(request: Request) {
  return handleOptions(request)
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const ip = getClientIp(request)
  const rl = rateLimit(`transfers:detail:${ip}`, 20, 60_000)
  if (!rl.ok) {
    const res = NextResponse.json(
      { error: 'Rate limited', resetAt: rl.resetAt },
      { status: 429 },
    )
    setCorsHeaders(res, request)
    return res
  }

  try {
    const pinned = request.nextUrl.searchParams.get('snapshot')
    const saga = pinned
      ? await loadSnapshot(id, pinned)
      : await db.$transaction((tx) =>
          readSnapshot(tx, id, new Date().toISOString()),
        )
    if (!saga) {
      const res = NextResponse.json(
        { error: 'Saga not found' },
        { status: 404 },
      )
      setCorsHeaders(res, request)
      return res
    }

    const res = NextResponse.json({
      saga,
      sources: saga.reports,
      posts: saga.social.posts,
      timeline: saga.social.timeline,
    })
    setCorsHeaders(res, request)
    return res
  } catch (err) {
    console.error('[api/transfers/[id]] GET error:', err)
    const res = NextResponse.json(
      { error: 'Failed to load saga detail' },
      { status: 500 },
    )
    setCorsHeaders(res, request)
    return res
  }
}
