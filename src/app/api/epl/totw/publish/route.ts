import { NextResponse, type NextRequest } from 'next/server'
import { isAdminAuthorized, unauthorizedResponse } from '@/lib/admin-auth'
import { rateLimit, getClientIp } from '@/lib/rate-limit'

export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return unauthorizedResponse()
  }

  const ip = getClientIp(request)
  const rl = rateLimit(`epl-totw-publish:${ip}`, 1, 60_000)
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Publish rate limit — please wait a minute' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
        },
      },
    )
  }

  return NextResponse.json(
    { totw: null, error: 'Awaiting enough fan reactions' },
    { status: 409 },
  )
}
