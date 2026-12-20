/**
 * POST /api/epl/totw/publish (admin-protected)
 *
 * Snapshot an already approved XI for a given matchweek.
 *
 *   Body: { matchweek: number, type: "totw" | "flops" }
 *
 * Rate-limit: 1 req/min/IP (admin-only).
 *
 * Only a complete reviewed edition may be copied to a database snapshot.
 */

import { NextResponse, type NextRequest } from 'next/server'
import { getDb } from '@/lib/db'
import { isAdminAuthorized, unauthorizedResponse } from '@/lib/admin-auth'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { publishedEplWeeks, weeklyXI } from '@/lib/epl-weekly-editions'
import { getLatestMatchweek } from '@/lib/totw-generator'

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
        headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) },
      },
    )
  }

  try {
    const body = await request.json().catch(() => ({}))
    const type = (body.type ?? 'totw') as 'totw' | 'flops'
    let matchweek = Number(body.matchweek ?? 0)
    if (!matchweek || matchweek < 1) {
      matchweek = await getLatestMatchweek(getDb())
    }

    if (matchweek === 0) {
      return NextResponse.json(
        {
          error: 'No completed matches found — cannot publish TOTW before EPL matchweek 1',
        },
        { status: 400 },
      )
    }

    const edition = publishedEplWeeks.find(e => e.matchweek === matchweek)
    const players = edition ? weeklyXI(edition, type) : []
    if (!edition || players.length !== 11) {
      return NextResponse.json({ error: 'A complete reviewed XI is required' }, { status: 409 })
    }
    const key = { league: 'EPL', season: '2026-27', matchweek, type }
    const publishedAt = new Date(edition.publishedAt)
    const create = players.map(({ playerName, teamCode, position, sentiment, order }) =>
      ({ playerName, teamCode, position, sentiment, order }))
    const totw = await getDb().teamOfTheWeek.upsert({
      where: { league_season_matchweek_type: key },
      create: { ...key, publishedAt, players: { create } },
      update: { publishedAt, formation: '4-3-3', players: { deleteMany: {}, create } },
      include: { players: true },
    })

    return NextResponse.json({
      success: true,
      totwId: totw.id,
      matchweek,
      type,
      playerCount: totw.players.length,
      publishedAt: totw.publishedAt,
    })
  } catch (err) {
    console.error('[api/epl/totw/publish] Error:', err)
    return NextResponse.json(
      { error: 'Publish failed — check server logs' },
      { status: 500 },
    )
  }
}
