// Read-only 2026/27 recovery. Only aggregate diagnostics leave the process.
// No credentials, no ranking writes, no endorsement inferred from a source match.
import {existsSync,readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {calendar,read,timing} from './free-round.mjs'
import {auditRound,linkedOriginals} from './free-evidence.mjs'
import {deadline} from '../src/lib/day-one.ts'
import {confirmed18} from '../src/lib/verified-finish.ts'
import {aggregatePosts,postIdentity} from '../src/lib/fan-xi.ts'
import {publishedFanWeeks} from '../src/lib/published-fan-weeks.ts'
import {replayHistory} from '../src/lib/history-replay.ts'
import recovered from '../src/lib/recovered-weeks.json' with {type:'json'}
import {liveUrl} from '../src/lib/round-feeds.ts'
import history from '../docs/research/history-audit.json' with {type:'json'}

export const order=[18,14,17,2,4,7,9,11,13,1,3,5,6,8,10,12,15,16]

export function publishedCoverage(week){
  if(week>=1&&week<=15){
    const entry=recovered.find(e=>e.edition.matchweek===week)
    const replay=entry&&replayHistory(entry.edition,entry.round)
    if(entry&&!replay)throw Error('Invalid historical edition')
    const sources=replay?.sources??[]
    const links=new Set(sources.flatMap(s=>s.urls.map(url=>postIdentity(url)?.id).filter(Boolean)))
    return {week,storedPlayers:sources.length,distinctStoredLinks:links.size}
  }
  const edition=publishedFanWeeks.find(e=>e.matchweek===week)
  if(!edition)throw Error('Missing published week')
  const players=edition.players.filter(p=>aggregatePosts(p.posts))
  const links=new Set(players.flatMap(p=>p.posts.map(post=>postIdentity(post.url)?.id).filter(Boolean)))
  return {week,storedPlayers:players.length,distinctStoredLinks:links.size,storedOnly:true}
}

export async function recover(state,{boot,fixtures,season},load=read,now=Date.now()){
  const {week}=state
  if(season!==2026||state.season!==season||!order.includes(week)||state.reviewOnly!==true)
    throw Error('Checkpoint mismatch')
  const games=fixtures.filter(g=>g.event===week)
  if(games.length!==10||new Set(games.map(g=>g.id)).size!==10||games.some(g=>!g.finished||!g.started))
    throw Error('Incomplete round')
  const round=week===18?confirmed18(games,now):history.find(r=>r.week===week)
  const cutoff=round?deadline(round,games):(await timing(games,boot.teams,load,now))?.cutoff
  if(!cutoff||(state.timing?.cutoff!=null&&state.timing.cutoff!==cutoff))
    throw Error('Missing or changed window')
  const rows=(await load(liveUrl(week))).elements
  const originals=linkedOriginals(state)
  const audit=await auditRound({...state,originals},boot,games,rows,{cutoff},{},load,now)
  const stored=week<=15?publishedCoverage(week):{}
  return {week,...stored,cutoff:new Date(cutoff).toISOString(),windowOpen:audit.provisional,played:audit.played,
    discovery:state.items.length,recognized:state.items.filter(p=>postIdentity(p.url)).length,
    originals:originals.length,extraReferences:originals.length-state.originals.length,
    reasons:audit.reasons,reviewCandidates:audit.xReview}
}

if(import.meta.main){
  const root=process.env.FP_PRIVATE_DIR||join(homedir(),'.fanpulse-review')
  const requested=process.argv.slice(2).map(Number)
  if(requested.some(w=>!order.includes(w)))throw Error('Expected MW1–18')
  const input=await calendar()
  for(const week of order.filter(w=>!requested.length||requested.includes(w))){
    try{
      if(week===16){console.log(JSON.stringify(publishedCoverage(week)));continue}
      const file=join(root,week<=15?'backfill':'','2026-'+week+'.json')
      if(!existsSync(file))throw Error('Missing checkpoint')
      const state=JSON.parse(readFileSync(file,'utf8'))
      if(state.week!==week)throw Error('Wrong week')
      console.log(JSON.stringify(await recover(state,input)))
    }catch(error){
      const blocked=/HTTP (403|429)/.test(error.message)
      const reason=/^(Missing checkpoint|Wrong week|Checkpoint mismatch|Incomplete round|Missing or changed window|HTTP \d{3}|Unresolved roster for fixture \d+)$/.test(error.message)
        ? error.message:'Could not verify inputs'
      console.log(JSON.stringify({week,error:reason}))
      process.exitCode=1
      if(blocked)break
    }
  }
}
