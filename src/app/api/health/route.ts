import { healthSummary } from '@/lib/pipeline-read'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { NextResponse } from 'next/server'
import { voteDb } from '@/lib/vote-store'
import { db } from '@/lib/db'
import pkg from '../../../../package.json'

export const dynamic = 'force-dynamic'

const appCommit =
  process.env.RENDER_GIT_COMMIT?.slice(0, 7) ||
  process.env.NEXT_PUBLIC_APP_COMMIT?.slice(0, 7) ||
  null

/**
 * GET /api/health
 *
 * Used by Fly.io's HEALTHCHECK and by uptime monitors.
 * Returns 200 ONLY if the Next.js server is up AND the SQLite DB is reachable.
 * Previously this returned 200 unconditionally — meaning Fly would route
 * traffic to a machine whose DB was corrupt or unreachable. Now a DB query
 * failure yields 503 so Fly can restart the machine.
 */
export async function GET(request: Request) {
  const ip = getClientIp(request)
  const rl = rateLimit(`health:${ip}`, 20, 60_000)
  if (!rl.ok) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } })
  }
  const started = Date.now()
  try {
    // Cheapest possible DB round-trip — just a count.
    await db.wCStage.count()
    const votes = voteDb()
    if (votes !== db) {
      await votes.$queryRaw`SELECT
        EXISTS(SELECT 1 FROM FanVote), EXISTS(SELECT 1 FROM TransferVote),
        EXISTS(SELECT 1 FROM PlayerBallot)`
    }
    return NextResponse.json({
      ...(await healthSummary()),
      voteStorage: votes === db ? 'local' : 'turso',
      status: 'ok',
      version: pkg.version,
      ...(appCommit ? { commit: appCommit } : {}),
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      dbLatencyMs: Date.now() - started,
    })
  } catch {
    console.error('[health] Database check failed')
    return NextResponse.json(
      {
        status: 'degraded',
        version: pkg.version,
        ...(appCommit ? { commit: appCommit } : {}),
        error: 'Database unreachable',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
      },
      { status: 503 },
    )
  }
}
