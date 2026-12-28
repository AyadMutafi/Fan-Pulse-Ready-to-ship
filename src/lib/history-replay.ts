import { buildPool, pickBoards, day, type Round } from './day-one.ts'
import { type FanEdition, postIdentity } from './fan-xi.ts'
import { hasEvidence } from './fan-rating.ts'
import { BOARD_SIZE } from './scoring.ts'
import { decodeSnowflakeDate, extractStatusIdFromXUrl } from './validate-x-url.ts'

// Reviewed inputs only. Never persist a reconstructed round as a Day+1 lock.
export function replayHistory(edition: FanEdition, round: Round) {
  const matchweek = round.week
  const ends = Object.values(round.finishes).map(t=>Date.parse(t))
  const cutoff = Math.max(...ends) + day
  if (matchweek !== edition.matchweek || matchweek < 1 || matchweek > 15 ||
      ends.length !== 10 || !Number.isFinite(cutoff) || cutoff > Date.now() ||
      cutoff !== Date.parse(edition.publishedAt)) return null
  const seen = new Set<string>()
  const players = edition.players.map(player => {
    const authors = new Set<string>()
    const posts = player.posts.filter(post => {
      const link = postIdentity(post.url)
      if (!link || seen.has(link.id) || !hasEvidence(post.url) || !post.excerpt?.trim() ||
          !post.authorKey?.trim() || authors.has(post.authorKey) || ![-1,0,1].includes(post.stance)) return false
      if (link.platform === 'x') {
        const time = decodeSnowflakeDate(extractStatusIdFromXUrl(post.url) ?? '')?.getTime()
        if (!time || time >= cutoff) return false
      }
      seen.add(link.id)
      authors.add(post.authorKey)
      return true
    })
    return {...player,posts}
  })
  const pool = buildPool({...edition,players},round,[])
  const sources = pool.map(p=>({name:p.playerName, urls:p.links}))
  // A handful of recovered players is not a competitive weekly ranking.
  const eligible = pool.length >= BOARD_SIZE ? pool : []
  return {matchweek, pool:eligible, ...pickBoards(eligible), sources, lockedAt:null, recovered:true as const}
}
