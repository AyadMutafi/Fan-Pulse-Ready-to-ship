import { EPL_CLUBS } from './epl-clubs.ts'

export const season = 2026
const hour = 3600000
const aliases: Record<string,string> = {
  'afc bournemouth':'BOU', 'brighton & hove albion':'BHA', 'newcastle':'NEW',
  'nottingham forest':'NFO', 'nottm forest':'NFO', 'tottenham':'TOT',
  'man city':'MCI', 'man united':'MUN', 'leeds':'LEE', 'coventry':'COV',
  'hull':'HUL', 'ipswich':'IPS',
}
export function club(name: string) {
  const n = name?.trim().toLowerCase()
  return EPL_CLUBS.find(t => t.name.toLowerCase() === n)?.code ??
    (Object.hasOwn(aliases,n) ? aliases[n] : undefined)
}
type Fixture = { id:number; week:number; kickoff:number; home:string; away:string }
export type Appearance = { id:number; name:string; code:string; position:string; minutes:number; rating:number|null }
export type Snapshot = Fixture & { players:Appearance[]; checked:number }
const validId = (id: unknown): id is number => Number.isSafeInteger(id) && Number(id) > 0

export function finished(rows: any[], now:number): Fixture[] {
  const fixtures = new Map<number,Fixture>()
  for (const r of rows) {
    if (r.league?.id !== 39 || r.league.season !== season || r.fixture?.status?.short !== 'FT') continue
    const {id,timestamp} = r.fixture
    if (timestamp*1000 > now) continue
    const week = Number(/^Regular Season - (\d{1,2})$/.exec(r.league.round)?.[1])
    const home = club(r.teams?.home?.name), away = club(r.teams?.away?.name)
    if (!validId(id) || !validId(timestamp) ||
        !home || !away || home === away || !(week >= 1 && week <= 38)) {
      console.warn('[ratings] Unrecognized EPL fixture', id)
      continue
    }
    fixtures.set(id,{id,week,home,away,kickoff:timestamp*1000})
  }
  return [...fixtures.values()]
}

export function parsePlayers(f:Fixture, rows:any[], checked:number):Snapshot {
  const players:Appearance[] = []
  const positions:Record<string,string> = {G:'GK',D:'DF',M:'MF',F:'FW'}
  const ids = new Set<number>()
  for (const code of [f.home,f.away]) {
    const team = rows.find(r=>club(r.team?.name) === code)
    if (!Array.isArray(team?.players)) throw Error('Missing team')
    for (const entry of team.players) {
      const games = entry.statistics?.[0]?.games
      if (!games) throw Error('Missing statistics')
      if (games.minutes == null || games.minutes === 0) continue
      const {id,name} = entry.player
      if (!validId(id) || ids.has(id) || typeof name !== 'string' || !name.trim() ||
          !Number.isInteger(games.minutes) || games.minutes < 1 || games.minutes > 150) throw Error('Invalid appearance')
      ids.add(id)
      const raw = games.rating
      const rating = /^(?:[0-9]|10)(?:\.\d+)?$/.test(String(raw)) && Number(raw) <= 10
        ? Math.round(Number(raw)*1000) : null
      players.push({id,name:name.trim(),code,position:positions[games.position] ?? '',minutes:games.minutes,rating})
    }
    if (players.filter(p=>p.code===code).length < 11) throw Error('Incomplete lineup')
  }
  return {...f,players,checked}
}

export function due(fixtures:Fixture[], saved:Snapshot[], now:number) {
  const cache = new Map(saved.map(s=>[s.id,s]))
  return fixtures.filter(f=>{
    const old = cache.get(f.id)
    if (!old || old.week !== f.week || old.kickoff !== f.kickoff) return true
    const elapsed = now-old.checked
    if (old.players.some(p=>p.rating === null)) return elapsed >= (now-f.kickoff < 12*hour ? hour : 7*24*hour)
    return (old.checked < f.kickoff+6*hour && now >= f.kickoff+6*hour) ||
      (old.checked < f.kickoff+48*hour && now >= f.kickoff+48*hour)
  }).sort((a,b)=> Number(cache.has(a.id))-Number(cache.has(b.id)) || b.kickoff-a.kickoff)
}

export function provider(key:string, request:typeof fetch = fetch) {
  let remaining = Infinity
  return async (path:string):Promise<any[]>=>{
    if (!key || remaining < 1) throw Error('Ratings quota or configuration')
    const res = await request('https://v3.football.api-sports.io/'+path, {
      headers:{'x-apisports-key':key}, cache:'no-store', redirect:'error', signal:AbortSignal.timeout(12000),
    })
    const quota = res.headers.get('x-ratelimit-requests-remaining')
    if (quota !== null) remaining = Number(quota)
    if (!res.ok) throw Error('Provider HTTP '+res.status)
    const body = await res.json()
    if (!Array.isArray(body.response) || Object.keys(body.errors ?? {}).length || body.paging?.total > 1)
      throw Error('Incomplete or rejected provider request')
    return body.response
  }
}

export async function syncRatings(saved:Snapshot[], read:ReturnType<typeof provider>,
  save:(snapshot:Snapshot)=>Promise<void>, now=Date.now(),
  retries:Map<number,number>=new Map(), defer:(id:number)=>Promise<void>=async()=>{}) {
  const fixtures = finished(await read('fixtures?league=39&season='+season),now)
  if (!fixtures.length) throw Error('No completed EPL fixtures returned')
  const queue = due(fixtures,saved,now).filter(f=>(retries.get(f.id) ?? 0)<=now)
  const cache = new Map(saved.map(s=>[s.id,s]))
  let updated=0, failed=0
  // One fixture list plus at most five individual requests per run.
  for (const f of queue.slice(0,5)) {
    let rows
    try { rows = await read('fixtures/players?fixture='+f.id) }
    catch { await defer(f.id); throw Error('Match ratings unavailable') }
    let snapshot:Snapshot
    try { snapshot = parsePlayers(f,rows,now) }
    catch { await defer(f.id); failed++; continue }
    const old = cache.get(f.id)
    if (old && old.players.some(p=>p.rating !== null &&
        !snapshot.players.some(q=>q.id===p.id && q.rating !== null))) { await defer(f.id); failed++; continue }
    await save(snapshot)
    updated++
  }
  return {completed:fixtures.length,updated,failed,pending:queue.length-updated}
}
