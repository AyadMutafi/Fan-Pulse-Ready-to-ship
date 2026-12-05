import { NextRequest, NextResponse } from 'next/server'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { setCorsHeaders, handleOptions } from '@/lib/cors'
import { scanTier1Feeds } from '@/lib/transfer-pulse/feed-scan'
import { ingestSagaPosts } from '@/lib/transfer-pulse/ingest'
import { listSnapshots } from '@/lib/transfer-pulse/snapshot'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Top 4 Tier 1 journalists — the most prolific transfer breakers.
// Scanning just these keeps the refresh fast (~20-30s) while catching
// the majority of breaking transfer news.
const TOP_JOURNALISTS = [
  'FabrizioRomano',
  'David_Ornstein',
  'DiMarzio',
  'Plettigoal',
]

export async function OPTIONS(request: Request) {
  return handleOptions(request)
}

export async function POST(request: NextRequest) {
  // Rate limit: 1 refresh / 30s / IP
  const ip = getClientIp(request)
  const rl = rateLimit(`transfers:refresh:${ip}`, 1, 30_000)
  if (!rl.ok) {
    const res = NextResponse.json(
      {
        error: 'Refresh rate-limited (1/30s)',
        resetAt: rl.resetAt,
        message: 'Please wait 30 seconds between refreshes.',
      },
      { status: 429 },
    )
    setCorsHeaders(res, request)
    return res
  }

  const log: string[] = []
  let complete = true
  const startedAt = Date.now()

  // ── Phase 1: Feed-scan TOP journalists (PUSH discovery) ────────────────
  // Uses Z.ai web_search fallback when XAI_API_KEY is not configured.
  // Each journalist gets 3 web_search queries with 2.5s delays, so 4
  // journalists ≈ 30s. We scan with skipVerifyClub=true for speed.
  try {
    const feedScan = await scanTier1Feeds({
      journalistHandles: TOP_JOURNALISTS,
      maxAgeDays: 14,
      skipVerifyClub: true,
    })
    log.push(
      `feed-scan: ${feedScan.journalistsScanned} journalists, ` +
        `${feedScan.postsConsidered} posts, ` +
        `+${feedScan.sagasCreated} new, +${feedScan.sourcesAdded} sources ` +
        `(${(feedScan.durationMs / 1000).toFixed(1)}s)`,
    )
    if (feedScan.errors.length > 0) {
      complete = false
      log.push(`feed-scan errors: ${feedScan.errors.join('; ').slice(0, 200)}`)
    }
  } catch (err) {
    complete = false
    log.push(`feed-scan failed: ${String(err).slice(0, 160)}`)
  }

  // ── Phase 2: Ingest fan posts for the top 3 most-buzz active sagas ─────
  // This refreshes sentiment scores so the cards show current fan mood.
  // (Discovery phase is intentionally SKIPPED here — it's too slow for a
  //  user-triggered refresh because verifyPlayerCurrentClub makes extra
  //  web_search calls that hit 429s. Feed-scan above already catches all
  //  top-journalist posts via the PUSH path.)
  try {
    const topSagas = await db.transferSaga.findMany({
      where: { status: 'active' },
      orderBy: [{ sweepAttemptAt: 'asc' }, { id: 'asc' }],
      take: 3,
      select: { id: true, playerName: true },
    })
    let ingested = 0
    for (const saga of topSagas) {
      try {
        const r = await ingestSagaPosts(saga.id, 10)
        if (!r.error) ingested++
        else {
          complete = false
          log.push(r.error)
        }
      } catch {
        complete = false
      }
    }
    log.push(`ingest: ${ingested}/${topSagas.length} top sagas refreshed`)
  } catch (err) {
    complete = false
    log.push(`ingest failed: ${String(err).slice(0, 160)}`)
  }

  const durationMs = Date.now() - startedAt

  // ── Return the freshly refreshed active sagas ──────────────────────────
  try {
    const data = await listSnapshots('active', 30)
    const res = NextResponse.json({
      ...data,
      ok: complete,
      refreshed: complete,
      durationMs,
      log,
    })
    setCorsHeaders(res, request)
    return res
  } catch (err) {
    console.error('[api/transfers/refresh] final query error:', err)
    const res = NextResponse.json(
      {
        ok: false,
        refreshed: false,
        durationMs,
        log,
        error: 'Refresh completed but failed to return sagas',
      },
      { status: 503 },
    )
    setCorsHeaders(res, request)
    return res
  }
}
