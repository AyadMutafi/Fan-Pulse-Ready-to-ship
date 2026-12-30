import { createHash } from 'node:crypto'
import { decodeSnowflakeDate } from './validate-x-url.ts'
import { hasEvidence } from './fan-rating.ts'
import { postIdentity, type FanCandidate, type FanEdition, type FanPost } from './fan-xi.ts'
import type { FPLBootstrapElement, FPLBootstrapTeam, FPLFixtureRaw } from './fpl-api'
import type { live } from './round-feeds.ts'

type Game = Pick<FPLFixtureRaw, 'id' | 'team_h' | 'team_a' | 'kickoff_time'>
type Player = FanCandidate & { aliases: string[] }
type Reaction = { url: string; author: string; text: string; time: number }
type Env = Record<string, string | undefined>
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const positions = ['GK', 'DF', 'MF', 'FW'] as const

// Resolve all appearances from fixture-specific minutes, never from a shortlist.
export function participants(
  game: Game,
  elements: FPLBootstrapElement[],
  codes: Map<number, { code: string }>,
  rows: Awaited<ReturnType<typeof live>>,
) {
  const active = new Set(
    rows
      .filter((r) =>
        r.explain.some(
          (e) => e.fixture === game.id && e.stats.some((s) => s.identifier === 'minutes' && s.value > 0),
        ),
      )
      .map((r) => r.id),
  )
  const players: Player[] = []
  for (const p of elements) {
    const clubCode = codes.get(p.team)?.code,
      position = positions[p.element_type - 1]
    if (!active.has(p.id) || !clubCode || !position || ![game.team_h, game.team_a].includes(p.team)) continue
    const name = [p.first_name, p.second_name].join(' ').trim() || p.web_name
    const aliases = [...new Set([name, p.web_name, p.second_name].map(norm).filter((a) => a.length >= 3))]
    players.push({ name, aliases, clubCode, position, playerId: 'fpl-' + p.id, posts: [] })
  }
  const names = players.flatMap((p) => p.aliases)
  return players.map((p) => ({
    ...p,
    aliases: p.aliases.filter((a) => names.indexOf(a) === names.lastIndexOf(a)),
  }))
}

// Fully anchored opinions only for the additional language patterns. A mixed
// sentence, scoreline or unrelated adjective must not inherit the player's name.
function explicitOpinion(text:string, aliases:string[]){
  const clause=text.normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0652]/gu,'')
    .normalize('NFC').toLowerCase().trim().replace(/[!.。！]+$/u,'').replace(/\s+/gu,' ')
  const praise=/^(?:was |is |est |etait |a ete |fue |estuvo |es |foi |e |e stato |a fost |este |كان )?(?:unreal|outstanding|unplayable|phenomenal|world class|a wall|the difference|saved us|ran the show|a masterclass|magnifique|enorme|exceptionnel|imperial|incroyable|excelente|espectacular|un crack|increible|incrivel|brilhante|um craque|bravissimo|straordinario|il migliore|fantastic|el millor|magnific|genial|cel mai bun|رائع|ممتاز|نجم المباراة)$/u
  const criticism=/^(?:was |is |est |etait |a ete |fue |estuvo |es |foi |e |e stato |a fost |este |كان )?(?:a liability|a disaster|a passenger|a disgrace|wasteful|missed a sitter|made a howler|cost us the game|nul|catastrophique|decevant|pesimo|un desastre|malisimo|pessimo|fraco|decepcionante|un disastro|deludente|dolent|decebedor|dezastruos|slab|سيء|سيئ|كارثي|مخيب)$/u
  for(const alias of aliases){
    if(!alias||!clause.startsWith(alias+' '))continue
    const opinion=clause.slice(alias.length+1)
    if(praise.test(opinion))return 1
    if(criticism.test(opinion))return -1
  }
}

export function attribute(post: Reaction, players: Player[], start: number, end: number) {
  const link = postIdentity(post.url)
  if (
    !link ||
    !hasEvidence(post.url) ||
    !(post.time >= start && post.time < end) ||
    !post.author ||
    !post.text ||
    post.text.length > 240
  )
    return
  if (
    /[🙄🤡😂🤣😏🙃¿؟]|https?:|\?|\b(not|never|wasn't|isn't|hardly|sarcasm|betting|odds|transfer|signing)\b|\/s\b/iu.test(
      post.text,
    )
  )
    return
  if (/\b(?:no|non|pas|jamais|mais|pero|sin|mas|nao|nu|never|but|except|hardly)\b/.test(norm(post.text)) || /(?:^|\s)(?:لا|ليس|لم|ما|لكن|غير)(?:\s|$)/u.test(post.text)) return
  const text = ' ' + norm(post.text) + ' '
  if (/\b(if|would|could|should|sarcastic|wasnt|isnt|never|nothing)\b/.test(text)) return
  const hits = players.filter((p) => p.aliases.some((a) => text.includes(' ' + a + ' ')))
  if (hits.length !== 1) return
  const player = hits[0]
  const explicit=explicitOpinion(post.text,player.aliases)
  const good =
    /\b(brilliant|excellent|amazing|fantastic|superb|great|outstanding|class|motm|incredible|immense|good)\b/
  const bad = /\b(terrible|awful|dreadful|poor|horrible|woeful|useless|shocking|bad|atrocious)\b/
  const mixed = /\b(average|mixed|okay|mediocre|decent)\b/
  const direct = player.aliases.some((a) => {
    const after =
      text
        .split(' ' + a + ' ')[1]
        ?.replace(/^(?:was |is |has been |played |looked |had an? )?(?:absolutely |really |so |very )?/, '')
        .split(' ')[0] ?? ''
    return [good, bad, mixed].some((r) => r.test(after))
  })
  if (!direct && explicit===undefined) return
  const stance = explicit ?? (good.test(text) === bad.test(text) ? 0 : good.test(text) ? 1 : -1)
  return {
    player,
    id: link.id,
    fingerprint: digest(norm(post.text)),
    post: {
      url: post.url,
      excerpt: post.text,
      authorKey: digest(link.platform + ':' + post.author),
      stance,
    } as FanPost,
  }
}

async function api(url: string, headers: Record<string, string>, body?: string) {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    body,
    headers,
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw Error('Social feed HTTP ' + response.status)
  return response.json()
}
export function xLimit(env: Env) {
  const n = Number(env.FANPULSE_X_MONTHLY_POSTS)
  return env.X_BEARER_TOKEN && Number.isSafeInteger(n) && n >= 10 ? n : 0
}
export function redditEnabled(env: Env) {
  return !!(
    env.REDDIT_CLIENT_ID &&
    env.REDDIT_CLIENT_SECRET &&
    env.REDDIT_USER_AGENT &&
    env.REDDIT_APPROVED === '1' && env.REDDIT_NO_COST === '1'
  )
}
export async function redditSession(env: Env) {
  if (!redditEnabled(env)) throw Error('Approved no-cost Reddit access required')
  const agent = env.REDDIT_USER_AGENT!
  const basic = Buffer.from(env.REDDIT_CLIENT_ID + ':' + env.REDDIT_CLIENT_SECRET).toString('base64')
  const result = await api(
    'https://www.reddit.com/api/v1/access_token',
    {
      'User-Agent': agent,
      Authorization: 'Basic ' + basic,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    'grant_type=client_credentials',
  )
  if (!result.access_token) throw Error('Reddit authentication failed')
  return { 'User-Agent': agent, Authorization: 'Bearer ' + result.access_token }
}
export async function reddit(headers: Record<string, string>, clubs: string[], start: number, end: number, threadIds:string[] = []) {
  const searchNames = clubs.map(
    (c) =>
      (
        ({
          'Man Utd': 'Manchester United',
          'Man City': 'Manchester City',
          Spurs: 'Tottenham',
          Wolves: 'Wolverhampton',
          "Nott'm Forest": 'Nottingham Forest',
        }) as Record<string, string>
      )[c] ?? c,
  )
  const q = new URLSearchParams({
    q: 'title:"Match Thread" ' + searchNames.join(' '),
    sort: 'new',
    restrict_sr: '1',
    limit: '25',
    raw_json: '1',
  })
  // Keep the same verified source and match-title rules. Include the two
  // supporter communities so a missing r/soccer thread doesn't lose a fixture.
  const fans:Record<string,string>={
    Arsenal:'Gunners', 'Aston Villa':'avfc', Bournemouth:'AFCBournemouth',
    Brentford:'Brentford', Brighton:'BrightonHoveAlbion', Chelsea:'chelseafc',
    'Coventry City':'ccfc', 'Crystal Palace':'crystalpalace', Everton:'Everton',
    Fulham:'fulhamfc', 'Hull City':'HullCity', 'Ipswich Town':'IpswichTownFC', Leeds:'LeedsUnited',
    Liverpool:'LiverpoolFC', 'Man City':'MCFC', 'Man Utd':'reddevils',
    Newcastle:'NUFC',"Nott'm Forest":'nffc', Spurs:'coys', Sunderland:'safc',
  }
  const subs=['soccer',...clubs.map(c=>fans[c]).filter(Boolean)]
  if(threadIds.length>10||threadIds.some(id=>!/^[a-z0-9]+$/.test(id)))throw Error('Invalid thread ID')
  const listing = threadIds.length
    ? await api('https://oauth.reddit.com/api/info?raw_json=1&id='+threadIds.map(id=>'t3_'+id).join(','),headers)
    : await api('https://oauth.reddit.com/r/'+subs.join('+')+'/search?' + q, headers)
  const posts: Reaction[] = []
  for (const { data: t } of listing.data.children) {
    if (
      (threadIds.length && !threadIds.includes(t.id)) ||
      typeof t.id !== 'string' ||
      !/^[a-z0-9]+$/.test(t.id) ||
      !subs.some(s=>s.toLowerCase()===t.subreddit?.toLowerCase()) ||
      !/(?:post[- ]?)?match thread/i.test(t.title) ||
      !clubs.every((c, i) => [c, searchNames[i],...(c==='Coventry City'?['Coventry']:[])].some((n) => norm(t.title).includes(norm(n)))) ||
      !(t.created_utc * 1000 >= start - 7200000 && t.created_utc * 1000 < end)
    )
      continue
    const thread = await api(
      'https://oauth.reddit.com/r/'+t.subreddit+'/comments/' + t.id + '?limit=500&sort=top&raw_json=1',
      headers,
    )
    const queue = [...thread[1].data.children]
    for (const item of queue) {
      if (item.kind !== 't1') continue
      const c = item.data
      if (c.replies?.data?.children) queue.push(...c.replies.data.children)
      if (
        typeof c.author !== 'string' ||
        typeof c.id !== 'string' ||
        (threadIds.length && (!c.subreddit || c.edited!==false || !Number.isSafeInteger(c.created_utc))) ||
        (c.subreddit && c.subreddit.toLowerCase()!==t.subreddit.toLowerCase()) ||
        !(c.created_utc*1000>=start && c.created_utc*1000<end) ||
        c.link_id !== 't3_' + t.id ||
        !/^[a-z0-9]+$/.test(c.id) ||
        !c.author ||
        /^(?:\[deleted\]|automoderator)$|bot$/i.test(c.author) ||
        c.removed_by_category ||
        c.edited ||
        typeof c.body !== 'string'
      )
        continue
      posts.push({
        url: 'https://www.reddit.com/r/'+t.subreddit+'/comments/' + t.id + '/comment/' + c.id + '/',
        author: c.author,
        text: c.body,
        time: c.created_utc * 1000,
      })
    }
  }
  return posts
}
async function xPosts(token: string, terms: string[], clubs: string[], start: number, end: number) {
  const context = clubs
    .map((c) => norm(c))
    .filter(Boolean)
    .map((c) => '"' + c + '"')
    .join(' OR ')
  const query =
    '(' +
    terms.map((c) => '"' + c.replace(/"/g, '') + '"').join(' OR ') +
    ') (' +
    context +
    ' OR EPL OR "Premier League" OR MOTM) lang:en -is:retweet -is:quote'
  const params = new URLSearchParams({
    query,
    start_time: new Date(start).toISOString(),
    end_time: new Date(end).toISOString(),
    max_results: '10',
    'tweet.fields': 'author_id,created_at,referenced_tweets',
  })
  const result = await api('https://api.x.com/2/tweets/search/recent?' + params, {
    Authorization: 'Bearer ' + token,
  })
  if (result.errors?.length || result.meta?.result_count !== (result.data ?? []).length)
    throw Error('Partial X response')
  const posts: Reaction[] = []
  for (const r of result.data ?? []) {
    const time = Date.parse(r.created_at)
    if (
      typeof r.id !== 'string' ||
      typeof r.author_id !== 'string' ||
      !/^[1-9]\d{17,18}$/.test(r.id) ||
      !/^\d+$/.test(r.author_id) ||
      typeof r.text !== 'string' ||
      r.referenced_tweets?.some((v: { type: string }) => v.type !== 'replied_to') ||
      Math.abs((decodeSnowflakeDate(r.id)?.getTime() ?? 0) - time) >= 1000
    )
      continue
    posts.push({ url: 'https://x.com/i/status/' + r.id, author: r.author_id, text: r.text, time })
  }
  return posts
}

export async function socialWeek(
  week: number,
  games: Game[],
  teams: FPLBootstrapTeam[],
  elements: FPLBootstrapElement[],
  codes: Map<number, { code: string }>,
  rows: Awaited<ReturnType<typeof live>>,
  due: number,
  env: Env,
  reserve: () => Promise<boolean>,
): Promise<FanEdition | null> {
  const selected = new Map<string, FanCandidate>()
  const seen = new Set<string>()
  const session = redditEnabled(env) ? await redditSession(env).catch(() => undefined) : undefined
  for (const game of games) {
    const start = Date.parse(game.kickoff_time)
    const players = participants(game, elements, codes, rows)
    const clubs = [game.team_h, game.team_a].map((id) => teams.find((t) => t.id === id)?.name ?? '')
    if (!players.length || !clubs.every(Boolean)) continue
    const posts: Reaction[] = []
    const names = players.flatMap((p) =>
      p.aliases.length ? [p.aliases.reduce((a, b) => (a.length <= b.length ? a : b))] : [],
    )
    const queries: string[][] = []
    for (const name of names) {
      const last = queries.at(-1)
      if (!last || last.join(' OR ').length + name.length + last.length * 2 > 345) queries.push([name])
      else last.push(name)
    }
    if (session)
      posts.push(
        ...(await reddit(session, clubs, start, due).catch(() => {
          console.warn('[weekly] Reddit unavailable', game.id)
          return []
        })),
      )
    for (const terms of queries) {
      if (!xLimit(env) || start <= Date.now() - 7 * 86400000 || !(await reserve())) break
      posts.push(
        ...(await xPosts(env.X_BEARER_TOKEN!, terms, clubs, start, due).catch(() => {
          console.warn('[weekly] X unavailable', game.id)
          return []
        })),
      )
    }
    for (const item of posts) {
      if (
        item.url.startsWith('https://x.com/') &&
        !clubs.some((c) => norm(item.text).includes(norm(c))) &&
        !/\b(epl|premier league|pl|matchday|motm)\b/i.test(item.text)
      )
        continue
      const hit = attribute(item, players, start, due)
      if (!hit || seen.has(hit.id) || seen.has(hit.fingerprint)) continue
      const { player, post } = hit
      const existing = selected.get(player.playerId) ?? player
      if (existing.posts.some((p) => p.authorKey === post.authorKey)) continue
      seen.add(hit.id)
      seen.add(hit.fingerprint)
      selected.set(player.playerId, { ...existing, posts: [...existing.posts, post] })
    }
  }
  return selected.size
    ? { matchweek: week, publishedAt: new Date(due).toISOString(), players: [...selected.values()] }
    : null
}
