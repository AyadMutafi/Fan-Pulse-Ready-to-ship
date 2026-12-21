import { minimumPlayerPosts } from './player-evaluation.ts'
// Editorial tool only. Never called from a browser request.
import { createHash } from 'node:crypto'
import { decodeSnowflakeDate } from './validate-x-url.ts'

const day = 86400000
export interface Assignment {
  playerId: string
  name: string
  clubCode: string
  matchweek: number
  fixtureId: string
  kickoff: string
  frozenAt: string
  fullTime: string
  minutes: number
}
interface Post { id: string; author: string; at: string; url: string; fingerprint: string }
export interface Slot {
  key: string
  start: string
  end: string
  query: string
  retrieved: string
  pages: number
  posts: Post[]
}
export function schedule(a: Assignment) {
  const start = Date.parse(a.kickoff), end = Date.parse(a.fullTime)
  if (!a.playerId || !a.fixtureId || !/^[A-Z]{3}$/.test(a.clubCode) ||
      !/^[\p{L}\p{M} .’'-]{2,80}$/u.test(a.name) ||
      !Number.isInteger(a.matchweek) || a.matchweek < 1 || a.matchweek > 38 ||
      !(Date.parse(a.frozenAt) < start && end > start && end - start < day) ||
      !Number.isInteger(a.minutes) || a.minutes <= 0 || a.minutes > 130) throw Error('Verify assignment and appearance')
  return [[start, end], [end, end + day]].map(([from, to], index) => ({
    key: JSON.stringify([a.playerId, a.clubCode, a.matchweek, a.fixtureId, a.frozenAt, index]),
    start: new Date(from).toISOString(), end: new Date(to).toISOString(),
    query: `"${a.name}" -is:retweet`,
  }))
}

type Window = ReturnType<typeof schedule>[number]
export async function collect(window: Window, token: string, request = fetch, now = Date.now()): Promise<Slot> {
  if (!token || Date.parse(window.end) > now - 30000 || Date.parse(window.start) <= now - 7 * day)
    throw Error('Missing credentials or window outside recent search')
  const posts = new Map<string, Post>()
  const params = new URLSearchParams({
    query: window.query, start_time: window.start, end_time: window.end,
    max_results: '100', 'tweet.fields': 'author_id,created_at',
  })
  for (let pages = 1; pages <= 10; pages++) {
    const response = await request('https://api.x.com/2/tweets/search/recent?' + params, {
      headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw Error('X HTTP ' + response.status)
    const { data = [], meta, errors } = await response.json()
    if (errors?.length || !Array.isArray(data) || meta?.result_count !== data.length)
      throw Error('Partial search response')
    for (const row of data) {
      const time = Date.parse(row.created_at)
      if (typeof row.id !== 'string' || !/^\d{18,19}$/.test(row.id) ||
          typeof row.author_id !== 'string' || !/^\d+$/.test(row.author_id) ||
          !(time >= Date.parse(window.start) && time < Date.parse(window.end)) ||
          !(Math.abs((decodeSnowflakeDate(row.id)?.getTime() ?? 0) - time) < 1000) ||
          typeof row.text !== 'string' || !row.text.trim()) throw Error('Invalid post metadata')
      const text = row.text.normalize('NFKC').toLowerCase().replace(/https?:\/\/\S+/g, '').replace(/[^\p{L}\p{N}]/gu, '')
      if (!text) throw Error('Missing original text')
      posts.set(row.id, { id: row.id, author: row.author_id, at: row.created_at,
        url: 'https://x.com/i/status/' + row.id,
        fingerprint: createHash('sha256').update(text).digest('hex') })
    }
    if (meta.next_token === undefined) return { ...window, retrieved: new Date(now).toISOString(), pages, posts: [...posts.values()] }
    if (typeof meta.next_token !== 'string' || !meta.next_token) throw Error('Invalid pagination')
    params.set('next_token', meta.next_token)
  }
  throw Error('Truncated search')
}

// One appearance per assignment. Multiple appearances require joint attribution
// and are held for review by the caller. Never pool weeks to reach the threshold.
export function assess(a: Assignment, slots: Slot[], decisions: Record<string, unknown>, cleared: boolean, now = Date.now()) {
  const windows = schedule(a)
  const cutoff = Date.parse(a.fullTime) + 2 * day
  const complete = windows.flatMap(w => {
    const matches = slots.filter(s => s.key === w.key && s.query === w.query && s.start === w.start && s.end === w.end &&
      Date.parse(s.retrieved) >= Date.parse(w.end) && Date.parse(s.retrieved) <= Math.min(now, cutoff) &&
      s.pages >= 1 && s.posts.every(p => ['exclude', -1, 0, 1].includes(decisions[p.id] as number)))
    return matches.length === 1 ? matches : []
  })
  const seen = new Set<string>(), copies = new Set<string>(), authors = new Map<string, number[]>()
  const retained: string[] = []
  for (const p of complete.flatMap(s => s.posts).sort((x,y) => Date.parse(x.at) - Date.parse(y.at) || x.id.localeCompare(y.id))) {
    const stance = decisions[p.id]
    if (typeof stance !== 'number' || seen.has(p.id) || copies.has(p.fingerprint)) continue
    seen.add(p.id)
    copies.add(p.fingerprint)
    const scores = authors.get(p.author) ?? []
    if (scores.length === 3) continue
    authors.set(p.author, [...scores, stance])
    retained.push(p.url)
  }
  const eligible = cleared && now >= cutoff && retained.length >= minimumPlayerPosts
  // Means in sixths keep the 1, 2 and 3 post denominators exact.
  const sum = [...authors.values()].reduce((n, xs) => n + xs.reduce((x,y) => x+y, 0) * (6 / xs.length), 0)
  return { completed: complete.length, scheduled: windows.length, authors: authors.size, playerPosts: retained.length, retained,
    sentiment: eligible ? Math.round(5000 * (6 * authors.size + sum) / (6 * authors.size)) : null }
}

// Export only reviewed material. The worker keeps raw text and author IDs private.
// The reviewer supplies the original text again to check an approved excerpt
// against the same normalized fingerprint used at collection.
export function reviewedCandidate(a:Assignment, slots:Slot[], review:{
  decisions:Record<string,unknown>
  position:string
  quotes?:Record<string,{original:string;excerpt:string}>
}, cleared:boolean, now=Date.now()) {
  const result=assess(a,slots,review.decisions,cleared,now)
  const position=review.position
  if (result.sentiment===null || !['GK','DF','MF','FW'].includes(position)) return null
  const authors=new Map<string,string>()
  const byUrl=new Map(slots.flatMap(s=>s.posts.map(p=>[p.url,p] as const)))
  const posts=result.retained.map(url=>{
    const p=byUrl.get(url)!
    if (!authors.has(p.author)) authors.set(p.author,String(authors.size+1))
    const entry=review.quotes?.[p.id]
    if (entry) {
      const text=entry.original.normalize('NFKC').toLowerCase().replace(/https?:\/\/\S+/g,'').replace(/[^\p{L}\p{N}]/gu,'')
      if (!entry.excerpt.trim() || entry.excerpt.length>240 || !entry.original.includes(entry.excerpt) ||
          createHash('sha256').update(text).digest('hex')!==p.fingerprint) throw Error('Quote does not match collection')
    }
    return {url,authorKey:authors.get(p.author)!,stance:review.decisions[p.id],excerpt:entry?.excerpt}
  })
  if (!posts.some(p=>p.excerpt)) return null
  return {playerId:a.playerId,name:a.name,clubCode:a.clubCode,position,posts}
}
