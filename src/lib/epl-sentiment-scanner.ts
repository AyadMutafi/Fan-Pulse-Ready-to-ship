import type { PrismaClient } from '@prisma/client'
import { searchXPostsGeneric } from '@/lib/grok-x-search'
import { AWAITING } from './league-pulse-engine'

// The bounded discovery query has no fixture slots, verified appearances or frozen author decisions.
export async function scanPlayerSentiment(
  playerName: string,
  teamCode: string,
  matchweek?: number,
) {
  const base = {
    playerName,
    teamCode,
    sentimentScore: null,
    topQuote: null,
    status: AWAITING,
  }
  try {
    const result = await searchXPostsGeneric({
      query: playerName + ' ' + teamCode + ' EPL matchweek ' + matchweek,
      maxPosts: 10,
    })
    return {
      ...base,
      postCount: result.error ? null : result.posts.length,
      error: result.error ?? null,
    }
  } catch (error) {
    return { ...base, postCount: null, error: String(error) }
  }
}
export async function scanEPLPlayerSentiments(
  db: PrismaClient,
  matchweek: number,
  limit = 5,
) {
  const players = await db.leaguePlayer.findMany({
    where: { league: 'EPL', season: '2026-27' },
    orderBy: { id: 'asc' },
    take: limit,
  })
  const results: Awaited<ReturnType<typeof scanPlayerSentiment>>[] = []
  for (const p of players)
    results.push(await scanPlayerSentiment(p.name, p.teamCode, matchweek))
  return {
    scanned: results.length,
    updated: 0,
    errors: results.filter((r) => r.error).length,
    results,
  }
}
