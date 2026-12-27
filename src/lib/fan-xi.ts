import type { TOTWPlayerData } from './totw-view.ts'
import { evidencedRating, validScore } from './fan-rating.ts'
import { extractStatusIdFromXUrl } from './validate-x-url.ts'
import { minimumPlayerPosts } from './player-evaluation.ts'

export type Platform = 'reddit' | 'x'
export interface FanPost {
  url: string
  // Pseudonymous author key within a platform. No handles required.
  authorKey: string
  stance: -1 | 0 | 1
  excerpt?: string
}
export interface FanCandidate {
  playerId: string
  name: string
  clubCode: string
  position: 'GK' | 'DF' | 'MF' | 'FW'
  posts: readonly FanPost[]
}
export interface FanEdition {
  matchweek: number
  publishedAt: string
  players: readonly FanCandidate[]
}
export interface Signal {
  bpsMatches?: {bps:number;fixture:number;percent:number}[]
  officialUrl?: string | null
  stats?: { P?: number; raw?: number; T: number; epl: number | null }
  sentiment: number | null
  evidenceUrl?: string
  quote?: string
  playerPosts?: number
  sources?: Partial<Record<Platform, number>>
}

export function postIdentity(url: unknown) {
  if (typeof url !== 'string') return
  const x = extractStatusIdFromXUrl(url)
  if (x) return { platform: 'x' as const, id: 'x:' + x }
  const reddit =
    /^https:\/\/(?:(?:www|old)\.)?reddit\.com\/r\/[\w]+\/comments\/([a-z0-9]+)(?:\/[^/?#]+(?:\/([a-z0-9]+))?)?\/?(?:[?#].*)?$/i.exec(
      url,
    )
  if (reddit) return { platform: 'reddit' as const, id: 'reddit:' + reddit[1] + ':' + (reddit[2] ?? '') }
}

export function signalRating(row: Signal) {
  const link = postIdentity(row.evidenceUrl)
  if (
    !link ||
    typeof row.quote !== 'string' ||
    !row.quote.trim() ||
    !Number.isInteger(row.playerPosts) ||
    (row.playerPosts ?? 0) < (row.stats?.T === row.playerPosts ? 1 : minimumPlayerPosts)
  )
    return null
  return evidencedRating(row.sentiment, row.evidenceUrl)
}

// Match the collection worker's author cap and equal weighting within each platform.
export function aggregatePosts(posts: readonly FanPost[]): Signal | null {
  const used = new Set<string>()
  const groups = new Map<string, number[]>()
  let quote = '',
    evidenceUrl = ''
  for (const post of posts ?? []) {
    const link = postIdentity(post.url)
    if (
      !link ||
      typeof post.authorKey !== 'string' ||
      !post.authorKey.trim() ||
      used.has(link.id) ||
      ![-1, 0, 1].includes(post.stance) ||
      !evidencedRating(50 * (1 + post.stance), post.url)
    )
      continue
    const key = link.platform + ':' + post.authorKey
    const group = groups.get(key) ?? []
    if (group.length >= 3) continue
    group.push(post.stance)
    groups.set(key, group)
    used.add(link.id)
    if (!quote && typeof post.excerpt === 'string' && post.excerpt.trim() && post.excerpt.length <= 240) {
      quote = post.excerpt.trim().slice(0, 240)
      evidenceUrl = post.url
    }
  }
  if (used.size < minimumPlayerPosts || !quote) return null
  function mean(platform?: Platform) {
    const entries = [...groups].filter(([key]) => !platform || key.startsWith(platform + ':'))
    if (!entries.length) return
    const sum = entries.reduce(
      (total, [, group]) => total + group.reduce((a, b) => a + b, 0) * (6 / group.length),
      0,
    )
    return Math.round((5000 * (6 * entries.length + sum)) / (6 * entries.length)) / 100
  }
  const sentiment = mean()
  if (!validScore(sentiment)) return null
  return {
    sentiment,
    quote,
    evidenceUrl,
    playerPosts: used.size,
    sources: { reddit: mean('reddit'), x: mean('x') },
  }
}

export function selectFanXI(edition: FanEdition, type: 'totw' | 'flops') {
  const candidates = edition.players
    .flatMap((p) => {
      const signal = aggregatePosts(p.posts)
      if (
        !signal ||
        !signalRating(signal) ||
        !p.playerId.trim() ||
        !p.name.trim() ||
        !/^[A-Z]{3}$/.test(p.clubCode)
      )
        return []
      return [{ p, signal }]
    })
    .sort(
      (a, b) =>
        (type === 'totw' ? 1 : -1) * (b.signal.sentiment! - a.signal.sentiment!) ||
        a.p.playerId.localeCompare(b.p.playerId),
    )
  const ids = new Set<string>(),
    names = new Set<string>()
  const slots = ['GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'FW', 'FW', 'FW']
  const players: TOTWPlayerData[] = []
  for (const [order, position] of slots.entries()) {
    const key = (p: FanCandidate) => p.clubCode + '|' + p.name.toLowerCase().trim().replace(/\s+/g, ' ')
    const pick = candidates.find(
      ({ p }) => p.position === position && !ids.has(p.playerId) && !names.has(key(p)),
    )
    if (!pick) return []
    const { p, signal } = pick
    ids.add(p.playerId)
    names.add(key(p))
    players.push({
      ...signal,
      playerName: p.name,
      teamCode: p.clubCode,
      position,
      order,
      pulseScore: signal.sentiment,
      photoUrl: null,
      matchInfo: '',
      trend: 'stable' as const,
    })
  }
  return players
}
