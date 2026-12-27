import { isReason, savedReason, type Votes } from '@/lib/matchday'
import { voteDb } from '@/lib/vote-store'
import { NextRequest, NextResponse } from 'next/server'
import { rateLimit, getClientIp } from '@/lib/rate-limit'

// GET /api/fan-vote?session=<sessionId>
// Returns aggregated fan votes for ALL teams, plus this session's own votes.
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const session = searchParams.get('session') || searchParams.get('sessionId') || ''

    const db = voteDb()
    const mine = session ? await db.fanVote.findMany({
      where: { sessionId: session },
      select: { teamCode: true, score: true, context: true },
    }) : []
    const myVotes = mine.map(v => ({ teamCode: v.teamCode, score: v.score, reason: savedReason(v.context) }))
    const revealed = new Set(myVotes.map(v => v.teamCode))

    // A bounded histogram (integer scores 0–100) gives the exact mean and split
    // from the same read. Never return another session's reason.
    const grouped = await db.fanVote.groupBy({
      by: ['teamCode', 'score'],
      _count: { score: true },
    })
    const totals = new Map<string, { sum: number; count: number; positive: number; mixed: number; negative: number }>()
    for (const { teamCode, score, _count } of grouped) {
      const t = totals.get(teamCode) ?? { sum: 0, count: 0, positive: 0, mixed: 0, negative: 0 }
      t.sum += score * _count.score
      t.count += _count.score
      t[score >= 60 ? 'positive' : score >= 50 ? 'mixed' : 'negative'] += _count.score
      totals.set(teamCode, t)
    }
    const votes: Votes['votes'] = Array.from(totals, ([teamCode, t]) => ({
      teamCode, score: Math.round(t.sum / t.count), count: t.count,
      ...(revealed.has(teamCode) ? {
        split: { positive: t.positive, mixed: t.mixed, negative: t.negative },
      } : {}),
    }))

    return NextResponse.json({ votes, myVotes }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (err) {
    console.error('[fan-vote GET] error:', err)
    return NextResponse.json(
      { error: 'Failed to fetch fan votes' },
      { status: 500 }
    )
  }
}

// POST /api/fan-vote
// Body: { teamCode: string, score: number, sessionId: string }
//
// Rate limited: 10 votes / minute / IP (in-memory, single-instance).
// This protects the Fan Mood metric from ballot-stuffing — the #1 user-facing
// number and the entire "social proof" marketing loop. Without it, a 5-line
// bash loop can flood every team's mood with 95s.
export async function POST(request: NextRequest) {
  try {
    // ── Rate limit (10 votes/min/IP) ──
    const ip = getClientIp(request)
    const rl = rateLimit(`fan-vote:${ip}`, 10, 60_000)
    if (!rl.ok) {
      return NextResponse.json(
        { error: 'Too many votes — please slow down', retryAfter: Math.ceil((rl.resetAt - Date.now()) / 1000) },
        { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } },
      )
    }

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Invalid JSON body' },
        { status: 400 }
      )
    }

    const { teamCode, score, sessionId } = body as {
      teamCode?: unknown
      score?: unknown
      sessionId?: unknown
    }

    // Validate teamCode: non-empty 3-letter string
    if (
      typeof teamCode !== 'string' ||
      teamCode.length !== 3 ||
      !/^[A-Za-z]{3}$/.test(teamCode)
    ) {
      return NextResponse.json(
        { error: 'teamCode must be a 3-letter string' },
        { status: 400 }
      )
    }

    // Validate score: 0-100 integer
    if (
      typeof score !== 'number' ||
      !Number.isInteger(score) ||
      score < 0 ||
      score > 100
    ) {
      return NextResponse.json(
        { error: 'score must be an integer between 0 and 100' },
        { status: 400 }
      )
    }

    // Validate sessionId: non-empty string
    if (typeof sessionId !== 'string' || sessionId.trim().length === 0) {
      return NextResponse.json(
        { error: 'sessionId must be a non-empty string' },
        { status: 400 }
      )
    }

    const reason: unknown = body.reason
    if (reason != null && !isReason(reason)) {
      return NextResponse.json({ error: 'Unknown reaction reason' }, { status: 400 })
    }
    // Reserve a namespace in the existing context field for club-level ballots.
    const context = reason == null ? 'GENERAL' : 'CLUB:' + reason
    const normalizedCode = teamCode.toUpperCase()

    // Upsert vote by [teamCode, sessionId] unique constraint
    const vote = await voteDb().fanVote.upsert({
      where: {
        teamCode_sessionId: {
          teamCode: normalizedCode,
          sessionId,
        },
      },
      update: { score, context },
      create: {
        teamCode: normalizedCode,
        score,
        context,
        sessionId,
      },
    })

    return NextResponse.json({
      success: true,
      vote: {
        teamCode: vote.teamCode,
        score: vote.score,
        sessionId: vote.sessionId,
        reason: savedReason(vote.context),
      },
    })
  } catch (err) {
    console.error('[fan-vote POST] error:', err)
    return NextResponse.json(
      { error: 'Failed to submit fan vote' },
      { status: 500 }
    )
  }
}
