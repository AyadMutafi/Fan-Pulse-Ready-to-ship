import { voteDb } from '@/lib/vote-store'
import { transferKey } from '@/lib/vote-config'
/**
 * GET /api/transfers — list active transfer sagas, sorted by buzz volume.
 *
 * Public, read-only, rate-limited (20 req/min/IP).
 *
 * Anti-hallucination: this route only returns sagas that were created by the
 * Tier-1-gated discovery pipeline. It never invents sagas. If no sagas exist
 * (e.g. XAI_API_KEY not configured yet), it returns an empty list — the
 * frontend renders an honest empty state.
 *
 * AUTO-REFRESH (added 2026-07-25):
 *   Before returning sagas, we check whether the newest active saga's
 *   `lastUpdatedAt` is older than 30 minutes. If so, we kick off a
 *   NON-BLOCKING background refresh (discovery + ingest for a small batch)
 *   via `maybeStartBackgroundRefresh()`. The response returns immediately
 *   with the current data; the refresh happens in the background for the
 *   NEXT request to see. Single-flight guarded (only one refresh at a time),
 *   fully try/catch-wrapped (a refresh failure never breaks the GET).
 */
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { setCorsHeaders, handleOptions } from '@/lib/cors'
import { publicSources, reporterCount, reviewed } from '@/lib/transfer-pulse/public-sources'
import { sanitizeXPostUrl } from '@/lib/validate-x-url'
import { isTransferDataStale, maybeStartBackgroundRefresh } from '@/lib/transfer-pulse/auto-refresh'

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
    if (stale) maybeStartBackgroundRefresh()
  } catch {
    // Defensive: staleness check itself failed — swallow and proceed.
  }

  try {
    const url = new URL(request.url)
    const statusParam = url.searchParams.get('status') || 'active'
    const limit = Math.min(
      50,
      Math.max(1, parseInt(url.searchParams.get('limit') || '30', 10) || 30),
    )

    // When status is 'all' (or omitted on the "All" filter), return sagas of
    // every status. Otherwise filter to the requested status.
    const where =
      statusParam === 'all' ? {} : { status: statusParam }

    const sagas = await db.transferSaga.findMany({
      where: { ...where, sources: { some: { url: { in: [...reviewed] } } } },
      orderBy: [{ buzzVolume: 'desc' }, { lastUpdatedAt: 'desc' }],

      include: {
        sources: {
          orderBy: { reportedAt: 'desc' },
        },
      },
    })

    const verifiedSagas = sagas.map(s => ({ ...s, sources: publicSources(s.sources) }))
      .filter(s => s.sources.length > 0).slice(0, limit)
    const ballots = voteDb()
    const key = (s: typeof verifiedSagas[number]) => ballots === db ? s.id : transferKey(s)
    const counts = verifiedSagas.length ? await ballots.transferVote.groupBy({
      by: ['sagaId','vote'], where: { sagaId: { in: verifiedSagas.map(key) } }, _count: { _all: true },
    }) : []
    const res = NextResponse.json({
      sagas: verifiedSagas.map((s) => {
        const rows = counts.filter(row => row.sagaId === key(s))
        const count = (vote: string) => rows.find(row => row.vote === vote)?._count._all ?? 0
        return {
          id: s.id,
          playerName: s.playerName,
          playerNationCode: s.playerNationCode,
          fromClubCode: s.fromClubCode,
          fromClubName: s.fromClubName,
          toClubCode: s.toClubCode,
          toClubName: s.toClubName,
          status: s.status,
          feeReported: s.feeReported,
          tier1Count: reporterCount(s.sources),
          fanReadLikelihood: s.fanReadLikelihood,
          buzzVolume: s.buzzVolume,
          buzzTrend: s.buzzTrend,
          excitedPct: s.excitedPct,
          skepticalPct: s.skepticalPct,
          dreadingPct: s.dreadingPct,
          avgSentiment: s.avgSentiment,
          firstReportedAt: s.firstReportedAt,
          lastUpdatedAt: s.lastUpdatedAt,
          resolvedAt: s.resolvedAt,
          // Anti-hallucination: null-out resolutionUrl if fabricated
          resolutionUrl: sanitizeXPostUrl(s.resolutionUrl),
          // Free-text explanation of why the saga was resolved
          // (completed: confirmation details; debunked: contradiction details)
          resolutionNotes: s.resolutionNotes,
          // Wikipedia/CC-BY-SA photo URL for the transfer TARGET player.
          // NULL when no photo → UI shows initials fallback.
          // Always https://upload.wikimedia.org/ when set.
          playerPhotoUrl: s.playerPhotoUrl,
          topSources: s.sources.slice(0, 3).map((src) => ({
            journalistName: src.journalistName,
            journalistHandle: src.journalistHandle,
            outlet: src.outlet,
            url: src.url,
            headline: src.headline,
            reportedAt: src.reportedAt,
          })),
          // ── Fan vote aggregation ──
          // "Is this a good signing?" — live approval percentage
          voteCounts: {
            good: count('good'), mixed: count('mixed'), bad: count('bad'),
            total: rows.reduce((total, row) => total + row._count._all, 0),
          },
          // Credibility label: completed → "Confirmed", active → "Reported", debunked → "Debunked"
          credibilityLabel:
            s.status === 'completed' ? 'Confirmed'
            : s.status === 'debunked' ? 'Debunked'
            : 'Reported',
        }
      }),
      count: verifiedSagas.length,
    })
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
