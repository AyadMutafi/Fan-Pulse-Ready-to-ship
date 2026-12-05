import { NextRequest, NextResponse } from 'next/server'
import { listSnapshots } from '@/lib/transfer-pulse/snapshot'
import { isAdminAuthorized, unauthorizedResponse } from '@/lib/admin-auth'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { setCorsHeaders, handleOptions } from '@/lib/cors'

export const dynamic = 'force-dynamic'

const DEFAULT_MIN_POSTS = 8
let minPosts = DEFAULT_MIN_POSTS

export async function OPTIONS(request: Request) {
  return handleOptions(request)
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request)
  const rl = rateLimit(`transfers:alerts:${ip}`, 20, 60_000)
  if (!rl.ok) {
    const res = NextResponse.json(
      { error: 'Rate limited', resetAt: rl.resetAt },
      { status: 429 },
    )
    setCorsHeaders(res, request)
    return res
  }

  try {
    const { sagas } = await listSnapshots('active', Infinity)
    const alerts = sagas.filter(
      (s) =>
        s.social.status === 'Fresh' &&
        s.social.trend === 'rising' &&
        s.social.d !== null &&
        s.social.d >= minPosts,
    )
    const res = NextResponse.json({
      alerts,
      count: alerts.length,
      config: { minPosts },
    })
    setCorsHeaders(res, request)
    return res
  } catch (err) {
    console.error('[api/transfers/alerts] GET error:', err)
    const res = NextResponse.json(
      { error: 'Failed to load alerts' },
      { status: 500 },
    )
    setCorsHeaders(res, request)
    return res
  }
}

export async function POST(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    const res = unauthorizedResponse()
    setCorsHeaders(res, request)
    return res
  }

  const body = await request.json().catch(() => null)
  if (!Number.isSafeInteger(body?.minPosts) || body.minPosts < 0)
    return NextResponse.json(
      { error: 'Expected a nonnegative minPosts' },
      { status: 400 },
    )
  minPosts = body.minPosts
  return NextResponse.json({ ok: true, config: { minPosts } })
}
