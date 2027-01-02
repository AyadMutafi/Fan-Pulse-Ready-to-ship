import { aggregatePosts, postIdentity, type FanEdition, type FanPost } from './fan-xi.ts'
import { hasEvidence } from './fan-rating.ts'
import { decodeSnowflakeDate } from './validate-x-url.ts'
import { BOARD_SIZE } from './scoring.ts'
import { minimumPlayerPosts } from './player-evaluation.ts'

// Only call with the approved collector output or the private reviewed export.
// A discovery checkpoint or a review queue is never a FanEdition.
export function promote(week: number, due: number, input: FanEdition | null) {
  if (
    !input ||
    ('reviewOnly' in input && input.reviewOnly) ||
    !Number.isInteger(week) ||
    week < 1 ||
    week > 38 ||
    input.matchweek !== week ||
    !Number.isFinite(due) ||
    Date.parse(input.publishedAt) !== due ||
    !Array.isArray(input.players)
  )
    return null
  const frequency = new Map<string, number>()
  for (const p of input.players) {
    if (!Array.isArray(p?.posts)) continue
    for (const post of p.posts) {
      const id = postIdentity(post?.url)?.id.toLowerCase()
      if (id) frequency.set(id, (frequency.get(id) ?? 0) + 1)
    }
  }
  const identity = (s: string) => (typeof s === 'string' ? s.trim().toLowerCase().replace(/\s+/g, ' ') : '')
  const players = input.players.flatMap((p) => {
    if (
      !Array.isArray(p?.posts) ||
      ('ambiguous' in p && p.ambiguous) ||
      !identity(p.playerId) ||
      !identity(p.name) ||
      !/^[A-Z]{3}$/.test(p.clubCode) ||
      !['GK', 'DF', 'MF', 'FW'].includes(p.position) ||
      input.players.filter(
        (q) =>
          identity(q?.playerId) === identity(p.playerId) ||
          (q?.clubCode === p.clubCode && identity(q.name) === identity(p.name)),
      ).length !== 1
    )
      return []
    const authors = new Set<string>()
    const texts = new Set<string>()
    const posts: FanPost[] = []
    for (const post of p.posts) {
      const link = postIdentity(post?.url)
      const author = identity(post?.authorKey)
      const text = identity(post?.excerpt)
      if (
        !link ||
        ('ambiguous' in post && post.ambiguous) ||
        ('reviewed' in post && post.reviewed !== true) ||
        frequency.get(link.id.toLowerCase()) !== 1 ||
        !hasEvidence(post.url) ||
        !author ||
        authors.has(author) ||
        ![-1, 0, 1].includes(post.stance) ||
        (post.excerpt !== undefined && (!text || post.excerpt.length > 240 || texts.has(text)))
      )
        continue
      if (link.platform === 'reddit' && link.id.endsWith(':')) continue
      if (link.platform === 'x' && !((decodeSnowflakeDate(link.id.slice(2))?.getTime() ?? NaN) < due))
        continue
      authors.add(author)
      if (text) texts.add(text)
      posts.push({ url: post.url, stance: post.stance, authorKey: author, excerpt: post.excerpt })
    }
    if (authors.size < minimumPlayerPosts || !aggregatePosts(posts)) return []
    posts.sort((a, b) => Number(!!b.excerpt) - Number(!!a.excerpt))
    return [{ playerId: p.playerId, name: p.name, clubCode: p.clubCode, position: p.position, posts }]
  })
  return players.length >= BOARD_SIZE ? { matchweek: week, publishedAt: input.publishedAt, players } : null
}
