// Matchday discovery only. Never interpret a timeline hit or model prediction as a vote.
import {readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
import {dictionary,normalize} from './player-coverage.mjs'
import {classify} from './local-sentiment.mjs'
import {participants,redditEnabled,redditSession,reddit} from '../src/lib/social-week.ts'
import {windowFor} from './historical-window.mjs'
import {liveUrl} from '../src/lib/round-feeds.ts'
import {postIdentity} from '../src/lib/fan-xi.ts'
import {decodeSnowflakeDate} from '../src/lib/validate-x-url.ts'
import audit from '../docs/research/history-audit.json' with {type:'json'}

const tags={ARS:'COYG',AVL:'UTV',BOU:'AFCB',BRE:'BrentfordFC',BHA:'BHAFC',CHE:'CFC',
 COV:'PUSB',CRY:'CPFC',EVE:'EFC',FUL:'FFC',HUL:'HCAFC',IPS:'ITFC',LEE:'LUFC',LIV:'YNWA',
 MCI:'MCFC',MUN:'GGMU',NEW:'NUFC',NFO:'NFFC',TOT:'COYS',SUN:'SAFC'}

// A current club can be wrong after a transfer. Side-specific historical stats
// take priority. An appearance still requires positive fixture-specific minutes.
export function historicalElements(games,elements) {
  const side=new Map()
  for(const game of games) for(const stat of game.stats??[]) for(const k of ['h','a']) {
    for(const {element} of stat[k]??[]) {
      const team=game['team_'+k]
      if(side.has(element)&&side.get(element)!==team) throw Error('Ambiguous historical club')
      side.set(element,team)
    }
  }
  return elements.map(p=>side.has(p.id)?{...p,team:side.get(p.id)}:p)
}
export function lineup(game,elements,teams,rows) {
  const codes=new Map(teams.map(t=>[t.id,{code:t.short_name}]))
  const squad=participants(game,elements,codes,rows)
  const ids=new Set(squad.map(p=>Number(p.playerId.slice(4))))
  const active=rows.filter(p=>p.explain.some(e=>e.fixture===game.id &&
    e.stats.some(s=>s.identifier==='minutes'&&s.value>0)))
  if (!active.length || ids.size!==active.length || active.some(p=>!ids.has(p.id)))
    throw Error('Unresolved roster for fixture '+game.id)
  return squad
}
// Known club, press, commentary and statistics feeds can point us to a match.
// Never infer supporter status from absence in this list.
const anchors=new Set(('ChelseaFC LFC SunderlandAFC CPFCAcademy BHAFC FulhamFC SpursOfficial CPFC '+
  'ChrisDHWaugh SJohnsonSport henrywinter AndyNaylorBHAFC Squawka IanDoyleSport mcgrathmike '+
  'SkySports_Keith ESPNnl NicoSchira DAZNFootball FabrizioRomano OliverKay AbsoluteChelsea '+
  'JamesPearceLFC David_Ornstein TelegraphDucker NizaarKinsella Matt_Law_DT JPercyTelegraph '+
  'Paddy_Boyland RobTannerLCFC GeorgeCaulkin TeleFootball MenInBlazers gunnerblog JacobsBen').toLowerCase().split(' '))
export function isAnchor(url) {
  return anchors.has(new URL(url).pathname.split('/')[1].toLowerCase())
}
const strip=html=>html.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim()
export function leads(posts,start,end) {
  const out=[]
  for(const p of posts) {
    const time=Date.parse(p.created_at)
    if(p.visibility!=='public'||p.reblog||p.edited_at||p.sensitive||!(time>=start&&time<end)||
      typeof p.content!=='string') continue
    const text=strip(p.content)
    const links=new Set()
    for(const source of [p.url,p.content,p.card?.url]) {
      for(const match of String(source??'').matchAll(/https:\/\/(?:www\.)?(?:twitter|x)\.com\/(\w{1,15})\/status\/(\d{17,20})(?!\d)/gi)) {
        const created=decodeSnowflakeDate(match[2])?.getTime()
        if(created>=start && created<end) links.add('https://x.com/'+match[1]+'/status/'+match[2])
      }
    }
    // A mirror can lead to an original URL but is never the original source.
    if(!links.size && p.account?.bot) continue
    out.push({text,lang:p.language,links:[...links],native:!links.size})
  }
  return out
}
export function matcher(squad,aliases) {
  const owners=new Map()
  for(const p of squad) for(const name of aliases[p.playerId]??[]) {
    if(name.length<3) continue
    if(!owners.has(name)) owners.set(name,new Set())
    owners.get(name).add(p.playerId)
  }
  return text=>{
    const s=' '+normalize(text)+' '
    const hits=new Set()
    for(const [name,ids] of owners) {
      if(!s.includes(' '+name+' ')) continue
      if(ids.size!==1) return
      hits.add([...ids][0])
    }
    if(hits.size===1) return [...hits][0]
  }
}

export async function discover(read,env={},weeks=audit.map(r=>r.week)) {
  const root='https://fantasy.premierleague.com/api/'
  const {teams,elements}=await read('b',root+'bootstrap-static/')
  const fixtures=await read('f',root+'fixtures/')
  const timing={fixtures,teams,rounds:audit}
  const aliases=dictionary(elements)
  const played=new Set(), candidates=[], summary=[], seen=new Set(), assignments=[]
  const approved=redditEnabled(env)&&env.REDDIT_NO_COST==='1'
  const session=approved?await redditSession(env):null
  const team=id=>teams.find(t=>t.id===id)
  for(const week of weeks) {
    const games=fixtures.filter(g=>g.event===week)
    if(games.length!==10) throw Error('Unexpected schedule MW'+week)
    const roster=historicalElements(games,elements)
    const rows=(await read('l'+week,liveUrl(week))).elements
    const info={week,appearances:0,queries:0,unavailable:0,mentions:0,originalLinks:0,anchors:0,reddit:0}
    const cache=new Map()
    for(const game of games) {
      const home=team(game.team_h),away=team(game.team_a)
      const span=windowFor({week,fixtureDate:game.kickoff_time.slice(0,10),opponent:away.name},home.name,timing)
      if(!span || new Date(span.end).toISOString()!==audit[week-1].cutoff) throw Error('Unverified cutoff MW'+week)
      const squad=lineup(game,roster,teams,rows)
      const match=matcher(squad,aliases)
      const tag=home.short_name+away.short_name
      const gameset={week,fixture:game.id,tag,players:squad.map(p=>p.playerId)}
      assignments.push(gameset)
      info.appearances+=squad.length
      for(const p of squad) played.add(p.playerId)
      const items=[]
      for(const [key,t,bound] of [['m',tag,span.end],['m','PremierLeague',span.end],
        ['c',tags[home.short_name],span.start+12600000],['c',tags[away.short_name],span.start+12600000]]) {
        if(!t) throw Error('Missing club watch tag')
        const id=key+week+'-'+t
        if(!cache.has(id)) {
          const url='https://mastodon.social/api/v1/timelines/tag/'+t+'?limit=40&max_id='+(BigInt(bound)<<16n)
          const posts=await read(id,url)
          info.queries++
          if(!Array.isArray(posts)) info.unavailable++
          cache.set(id,Array.isArray(posts)?posts:[])
        }
        const found=leads(cache.get(id),span.start,span.end)
        items.push(...found.filter(r=>t!=='PremierLeague'||r.text.toUpperCase().includes('#'+tag)))
      }
      if(session) {
        const comments=await reddit(session,[home.name,away.name],span.start,span.end)
        for(const c of comments) if(c.time>=span.start&&c.time<span.end) {
          items.push({text:c.text,links:[c.url],native:false})
          info.reddit++
        }
      }
      const duplicates=new Set()
      for(const item of items) {
        const id=match(item.text)
        if(!id||duplicates.has(normalize(item.text))) continue
        duplicates.add(normalize(item.text))
        info.mentions++
        for(const url of item.links) {
          const key=postIdentity(url)?.id
          if(!key||seen.has(key)) continue
          seen.add(key)
          info.originalLinks++
          if(key.startsWith('x:')&&isAnchor(url)){info.anchors++;continue}
          candidates.push({week,fixture:game.id,playerId:id,url,hint:classify(item.text,[item.lang??'en'])})
        }
      }
    }
    summary.push(info)
  }
  return {reviewOnly:true,registered:elements.length,played:played.size,redditEnabled:approved,summary,assignments,candidates}
}

// Respect server resets, retry once, and surface persistent limits as failures.
export async function timelineRead(url,request=fetch,sleep=pause,now=Date.now) {
  const get=()=>request(url,{redirect:'error',signal:AbortSignal.timeout(30000)})
  const response=await get()
  if(response.status!==429) return response
  const after=response.headers.get('retry-after')
  const delay=after && /^\d+$/.test(after) ? Number(after)*1000 :
    Date.parse(after||response.headers.get('x-ratelimit-reset'))-now()
  if(!(delay>=0 && delay<=600000)) return response
  await sleep(delay+1500)
  return get()
}

export async function publicRead(key,url) {
  if(process.env.FP_REPLAY) {
    try{return JSON.parse(readFileSync(join(process.env.FP_REPLAY,key),'utf8'))}
    catch(err){if(err.code==='ENOENT'&&/^[cm]\d+-/.test(key)) return null;throw err}
  }
  await pause(1600)
  const res=await timelineRead(url)
  if(!res.ok) throw Error(key+' HTTP '+res.status+' — stop this run; do not infer zero activity')
  return res.json()
}

if(import.meta.main) {
  const aggregate=process.argv[2]==='--summary'
  if(process.argv.length>3) throw Error('Pass one week list or --summary')
  const arg=aggregate?undefined:process.argv[2]
  const weeks=arg?arg.split(',').map(Number):undefined
  if(weeks && (new Set(weeks).size!==weeks.length || weeks.some(w=>!Number.isInteger(w)||w<1||w>15))) throw Error('Expected MW1–15')
  const report=await discover(publicRead,process.env,weeks)
  console.table(report.summary)
  console.log({registered:report.registered,played:report.played,links:report.candidates.length})
  if(report.summary.some(s=>s.unavailable)) process.exitCode=2
  if(aggregate && !process.exitCode) {
    const {assignments,candidates,...counts}=report
    writeFileSync('docs/research/history-discovery.json',JSON.stringify({
      ...counts,fixtures:assignments.length,reviewQueue:candidates.length
    },null,2)+'\n')
  }
  if(process.env.FP_REPORT && !process.exitCode) writeFileSync(process.env.FP_REPORT,JSON.stringify(report)+'\n',{mode:0o600})
}
