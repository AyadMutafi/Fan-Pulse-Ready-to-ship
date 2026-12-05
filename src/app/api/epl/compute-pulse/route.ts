import { NextResponse, type NextRequest } from 'next/server'
import { isAdminAuthorized, unauthorizedResponse } from '@/lib/admin-auth'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { z } from 'zod'
import { AWAITING, computeLeaguePulseScore } from '@/lib/league-pulse-engine'

export const runtime = 'nodejs'

// Authenticated replay of adjudicated inputs. No standings or public scores are published.
const evidence = z.object({
  player: z.string().min(1),
  week: z.string().regex(/^\d{4}-W\d{2}$/),
  fixtures: z.array(z.string().min(1)),
  slots: z.array(z.object({ id: z.string().min(1), complete: z.boolean() })),
  identityResolved: z.boolean(),
  integrityClear: z.boolean(),
  opinions: z.array(
    z.object({
      id: z.string(),
      author: z.string(),
      player: z.string(),
      fixture: z.string(),
      event: z.string().datetime(),
      slot: z.string(),
      type: z.string(),
      direction: z.union([z.literal(-1), z.literal(0), z.literal(1), z.null()]),
    }),
  ),
})

export async function POST(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return unauthorizedResponse()
  }

  const ip = getClientIp(request)
  const rl = rateLimit(`epl-compute:${ip}`, 1, 60_000)
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Compute rate limit — please wait a minute' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
        },
      },
    )
  }

  const body = await request.json().catch(() => null)
  if (body?.evidence) {
    const input = evidence.safeParse(body.evidence)
    if (!input.success)
      return NextResponse.json(
        { error: 'Invalid adjudicated player-week manifest' },
        { status: 400 },
      )
    const rating = computeLeaguePulseScore(input.data)
    return NextResponse.json({
      computed: Number(rating.score !== null),
      methodology: 'A1 provisional replay',
      pulseScore: rating.score,
      ...rating,
    })
  }
  return NextResponse.json({
    computed: 0,
    pulseScore: null,
    sentiment: null,
    trend: null,
    message: AWAITING,
  })
}
