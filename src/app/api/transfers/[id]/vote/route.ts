import { NextRequest, NextResponse } from 'next/server'
import { readSnapshot } from '@/lib/transfer-pulse/snapshot'
import { db } from '@/lib/db'
import { rateLimit, getClientIp } from '@/lib/rate-limit'

export const runtime = 'nodejs'

/**
 * POST /api/transfers/[id]/vote
 *
 * Fan vote on a transfer saga: "Is this a good signing?"
 *
 * Body: { vote: 'good' | 'mixed' | 'bad', sessionId: string }
 *
 * One vote per session per saga (enforced by @@unique).
 * If the session already voted, their vote is UPDATED (not duplicated).
 *
 * Returns the live aggregate:
 *   { goodPct, mixedPct, badPct, totalVotes, userVote }
 *
 * Anti-hallucination: vote counts are REAL. Never fabricated.
 */

const VALID_VOTES = ['good', 'mixed', 'bad'] as const
type VoteType = (typeof VALID_VOTES)[number]

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: sagaId } = await params

  // Rate limit: 10 votes per minute per IP (generous for genuine users)
  const ip = getClientIp(request)
  const rl = rateLimit(`transfer-vote:${ip}`, 10, 60_000)
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many requests — please slow down' },
      { status: 429 },
    )
  }

  try {
    const body = await request.json()
    const { vote, sessionId } = body

    // ── Validate ──
    if (!VALID_VOTES.includes(vote)) {
      return NextResponse.json(
        { error: `Invalid vote. Must be one of: ${VALID_VOTES.join(', ')}` },
        { status: 400 },
      )
    }

    if (!sessionId || typeof sessionId !== 'string' || sessionId.length < 3) {
      return NextResponse.json(
        { error: 'sessionId is required (min 3 chars)' },
        { status: 400 },
      )
    }

    // Check the saga exists
    const saga = await db.transferSaga.findUnique({
      where: { id: sagaId },
      select: { id: true, status: true },
    })

    if (!saga) {
      return NextResponse.json(
        { error: 'Transfer saga not found' },
        { status: 404 },
      )
    }

    // ── Upsert the vote (one per session per saga) ──
    // If the session already voted, update their vote. If not, create new.
    const snapshot = await db.$transaction(async (tx) => {
      await tx.transferVote.upsert({
        where: {
          sagaId_sessionId: { sagaId, sessionId },
        },
        create: {
          sagaId,
          vote: vote as VoteType,
          sessionId,
        },
        update: {
          vote: vote as VoteType,
        },
      })

      const result = await readSnapshot(tx, sagaId, new Date().toISOString())
      if (!result?.voteCounts) throw Error('Vote read unavailable')
      return { ...result, voteCounts: result.voteCounts }
    })
    return NextResponse.json({
      success: true,
      userVote: vote,
      ...snapshot.voteCounts,
      totalVotes: snapshot.voteCounts.total,
      saga: snapshot,
    })
  } catch (err) {
    console.error('[api/transfers/[id]/vote] Error:', err)
    return NextResponse.json(
      { error: 'Failed to record vote' },
      { status: 500 },
    )
  }
}
