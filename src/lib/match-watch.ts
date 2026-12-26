import { EPL_TEAMS } from './epl-teams.ts'

// Discovery only. An account is a place to look for replies, never evidence of fan opinion.
const accounts: Record<string, string> = {
  ARS: 'Arsenal', AVL: 'AVFCOfficial', BOU: 'afcbournemouth', BRE: 'BrentfordFC',
  BHA: 'OfficialBHAFC', CHE: 'ChelseaFC', COV: 'Coventry_City', CRY: 'CPFC',
  EVE: 'Everton', FUL: 'FulhamFC', HUL: 'HullCity', IPS: 'IpswichTown',
  LEE: 'LUFC', LIV: 'LFC', MCI: 'ManCity', MUN: 'ManUtd', NEW: 'NUFC',
  NFO: 'NFFC', TOT: 'SpursOfficial', SUN: 'SunderlandAFC',
}
export function watch(home: string, away: string) {
  const clubs = [home, away].map(code => EPL_TEAMS.find(t => t.code === code))
  if (home === away || !clubs[0] || !clubs[1]) throw Error('Unknown fixture')
  const tag = '#' + home + away
  const handles = ['premierleague', 'OfficialFPL', accounts[home], accounts[away]]
  const x = (query: string) => 'https://x.com/search?f=live&q=' + encodeURIComponent(query)
  const context = '(' + tag + ' OR ("' + clubs[0].name + '" "' + clubs[1].name + '"))'
  const filters = (key: string) => '(' + handles.map(h => key + ':' + h).join(' OR ') + ')'
  return {
    tag, handles,
    league: x(context + ' (#PL OR #PremierLeague OR #FPL)'),
    posts: x(context + ' -filter:retweets'),
    anchors: x(context + ' ' + filters('from')),
    replies: x('(' + tag + ' OR ' + filters('to') + ') filter:replies (' + home + ' OR ' + away +
      ' OR ' + tag + ' OR "' + clubs[0].name + '" OR "' + clubs[1].name + '")'),
    reddit: 'https://www.reddit.com/r/soccer/search/?restrict_sr=1&sort=new&q=' +
      encodeURIComponent('title:"match thread" ' + clubs.map(c => c?.name).join(' ')),
  }
}

export type Mention = { url: string; text: string; time: string; reply: boolean; cue: string }

// Keep only discoverable links and short excerpts for human review. No player scores.
export function discover(posts: unknown[], tag: string, now: number): Mention[] {
  const results: Mention[] = []
  const authors = new Set<string>()
  const texts = new Set<string>()
  for (const raw of posts) {
    const p = raw as { uri?: string; author?: { did?: string }
      record?: { text?: string; createdAt?: string; reply?: unknown; $type?: string } }
    const match = /^at:\/\/(did:plc:[a-z2-7]{24})\/app\.bsky\.feed\.post\/([a-z0-9]+)$/.exec(p?.uri ?? '')
    const record = p?.record
    if (!match || match[1] !== p.author?.did || record?.$type !== 'app.bsky.feed.post' ||
        typeof record.text !== 'string' || typeof record.createdAt !== 'string') continue
    const time = Date.parse(record.createdAt)
    const normalized = record.text.trim().toLowerCase().replace(/\s+/g, ' ')
    if (!Number.isFinite(time) || time > now || time < now - 86400000 ||
        !normalized.match(/#[a-z0-9_]+/g)?.includes(tag.toLowerCase()) ||
        authors.has(match[1]) || texts.has(normalized)) continue
    const positive = /\b(brilliant|excellent|superb|outstanding|fantastic)\b/.test(normalized)
    const negative = /\b(awful|dreadful|terrible|poor|woeful)\b/.test(normalized)
    const uncertain = /\?|\b(not|never|hardly|isn't|wasn't)\b/.test(normalized)
    authors.add(match[1])
    texts.add(normalized)
    results.push({
      url: 'https://bsky.app/profile/' + match[1] + '/post/' + match[2],
      text: record.text.slice(0, 240), time: new Date(time).toISOString(), reply: !!record.reply,
      cue: uncertain || positive === negative ? 'Review' : positive ? 'Praise term' : 'Criticism term',
    })
  }
  return results
}

export async function publicMentions(tag: string, signal: AbortSignal) {
  if (!/^#[A-Z]{6}$/.test(tag)) throw Error('Invalid match tag')
  const q = new URLSearchParams({ q: tag, sort: 'latest', limit: '50' })
  const response = await fetch('https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?' + q, {
    credentials: 'omit', redirect: 'error', signal, cache: 'no-store',
  })
  if (!response.ok) throw Error('Search unavailable')
  const data = await response.json()
  if (!Array.isArray(data?.posts)) throw Error('Incomplete search')
  return discover(data.posts, tag, Date.now())
}
