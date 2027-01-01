// Discovery only. No credentials, database client, scores or public writes.
import {calendar,read,cycle,empty,ingest} from './free-round.mjs'
import {auditRound,discussionSource,linkedOriginals} from './free-evidence.mjs'
import {liveUrl} from '../src/lib/round-feeds.ts'
import {postIdentity} from '../src/lib/fan-xi.ts'
import {deadline} from '../src/lib/day-one.ts'
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync,realpathSync} from 'node:fs'
import {join,sep} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'

export const instances=['mastodon.social','mastodon.online','mstdn.social','mas.to']
export function save(path,data){
  writeFileSync(path+'.next',JSON.stringify(data),{mode:0o600})
  renameSync(path+'.next',path)
}
const load=path=>existsSync(path)?JSON.parse(readFileSync(path,'utf8')):null
export function folder(dir){
  mkdirSync(dir,{recursive:true,mode:0o700})
  if((realpathSync(dir)+sep).startsWith(realpathSync(new URL('../',import.meta.url))+sep))throw Error('Use private storage')
  return dir
}
export function urls(tag,start,end){
  return [...instances.map(host=>'https://'+host+'/api/v1/timelines/tag/'+encodeURIComponent(tag)+'?limit=40&max_id='+(BigInt(end)<<16n)),
    'https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?'+new URLSearchParams({q:'#'+tag,sort:'latest',limit:'100',since:new Date(start).toISOString(),until:new Date(end).toISOString()})]
}
export async function chunk(path,state,jobs,fetchJob,limit=10,until=Infinity){
  const progress=state.progress??={done:[],failures:{}}
  let count=0
  // Make one pass over unseen pages before retrying failed reads.
  const pending=jobs.filter(j=>!progress.done.includes(j.id)&&!(progress.failures[j.id]>=3))
  pending.sort((a,b)=>(progress.failures[a.id]??0)-(progress.failures[b.id]??0))
  for(const job of pending){
    if(count>=limit||Date.now()>=until)break
    count++
    try{
      await fetchJob(job)
      progress.done.push(job.id)
      delete progress.failures[job.id]
    }catch{
      progress.failures[job.id]=(progress.failures[job.id]??0)+1
    }
    progress.lastAttempt=Date.now()
    save(path,state)
  }
  progress.finished=jobs.every(j=>progress.done.includes(j.id)||progress.failures[j.id]>=3)
  save(path,state)
  return count
}
// Add both club hashtags to the match tag on the same approved feeds.
// Keep old successes and failed keys. Do not replay the whole week on upgrade.
export function pageJobs(work,cutoff){
  return work.flatMap(w=>[...new Set(w.tags.slice(0,3).filter(Boolean))].flatMap(tag=>
    urls(tag,w.start,cutoff).map((url,i)=>({w,url,id:w.id+' '+url,
      platform:i===instances.length?'Bluesky':'Mastodon'}))))
}

export async function backfill(dir,only,seconds=55){
  const until=Date.now()+seconds*1000
  const base=folder(join(dir,'backfill'))
  const priority=[14,2,4,7,9,11,13,1,3,5,6,8,10,12,15]
  if(only&&!priority.includes(only))throw Error('Expected MW1–15')
  const backlog=(only?[only]:priority).map(week=>{
    const path=join(base,'2026-'+week+'.json')
    return {week,path,state:load(path)??empty(2026,week)}
  }).filter(x=>!x.state.reviewComplete||x.state.tagVersion!==2||x.state.auditVersion!==3)
  if(!backlog.length)return
  const {week,path,state}=backlog.sort((a,b)=>(a.state.progress?.lastAttempt??0)-(b.state.progress?.lastAttempt??0))[0]
  if(state.season!==2026||state.week!==week||state.reviewOnly!==true)throw Error('Checkpoint mismatch')
  // Advance the scheduler even on a calendar failure. Never let a bad
  // roster starve other weeks, and keep the previous successful pages.
  state.progress??={done:[],failures:{}}
  if(state.tagVersion!==2){
    state.tagVersion=2
    state.progress.finished=false
    state.reviewComplete=false
    delete state.decision
  }
  if(state.auditVersion!==3){
    state.auditVersion=3
    state.reviewComplete=false
    delete state.decision
  }
  state.progress.lastAttempt=Date.now()
  save(path,state)
  let roster
  const bounded=async url=>{
    if(Date.now()>=until)throw Error('Time budget exhausted')
    const response=await read(url)
    if(url===liveUrl(week))roster=response.elements
    return response
  }
  const {boot,fixtures,season}=await calendar(bounded)
  const games=fixtures.filter(g=>g.event===week)
  if(season!==2026||games.length!==10||games.some(g=>!g.finished))throw Error('Incomplete calendar')
  const audit=JSON.parse(readFileSync(new URL('../docs/research/history-audit.json',import.meta.url)))
  const round=audit.find(r=>r.week===week)
  const cutoff=deadline(round,games)
  if(!cutoff||cutoff>Date.now())throw Error('Unverified historical window')
  const now=Date.now()
  await cycle(boot,games,state,[],bounded,now,{},null,false,async({work})=>{
    if(state.pending.length||work.length!==10||state.timing?.cutoff!==cutoff)throw Error('Missing or changed inputs')
    const jobs=pageJobs(work,cutoff)
    if(state.progress.finished){
      // Page fetches and linked-original checks are separate resumable phases.
      // No OAuth, metered reads, retained text, or inferred approval.
      const review=state.review??={results:{}}
      // Filter known non-fan sources locally, before consuming a tick.
      const pool=linkedOriginals(state)
      const candidates=pool.filter(row=>!discussionSource(row.url))
      state.discussionSources=pool.length-candidates.length
      const batches=[]
      for(let offset=0;offset<candidates.length;offset+=4)
        batches.push({id:String(offset),originals:candidates.slice(offset,offset+4)})
      const auditPath=join(base,'audit-'+week+'.json')
      // An old partial batch can gain new URLs. Bind the audit to its exact inputs.
      const signature=JSON.stringify(candidates.map(o=>[o.fixture,o.url]))
      const saved=load(auditPath)??review
      const prior=saved.version===3&&saved.signature===signature?saved:{version:3,signature,results:{}}
      await chunk(auditPath,prior,batches,async batch=>{
        const result=await auditRound({...state,originals:batch.originals},boot,games,roster,state.timing,{},async url=>{
          await sleep(1100)
          return bounded(url)
        },now)
        if(result.unavailable)throw Error('Original unavailable')
        prior.results[batch.id]=result
      },2,until)
      state.review=prior
      state.reviewComplete=prior.progress.finished
      state.reviewCandidates=Object.values(prior.results).reduce((n,r)=>n+r.xReview,0)
      if(state.reviewComplete)state.decision=state.reviewCandidates?'Needs independent review':
        Object.keys(prior.progress.failures).length || Object.keys(state.progress.failures).length
          ?'Excluded from additions — incomplete source reads and no qualifying original recovered'
          :'Excluded from additions — no qualifying original in sampled pages'
      save(path,state)
      console.log(JSON.stringify({week,discussionSources:state.discussionSources,candidates:candidates.length,batches:prior.progress.done.length,reviewCandidates:state.reviewCandidates,decision:state.decision}))
      return
    }
    const initial=state.progress?.done.length??0
    state.checked=now
    const calls=await chunk(path,state,jobs,async({w,url,platform})=>{
      await sleep(700)
      const data=await read(url)
      const rows=platform==='Bluesky'?data.posts:data
      if(!Array.isArray(rows))throw Error('Missing page')
      ingest(state,w.id,platform,rows,w.match,w.start,cutoff)
    },10,until)
    console.log(JSON.stringify({week,initial,calls,done:state.progress.done.length,errors:Object.keys(state.progress.failures).length,
      finished:state.progress.finished,links:state.items.length,originals:state.originals.length,
      recognized:state.items.filter(p=>postIdentity(p.url)).length}))
  },null,round)
}
if(import.meta.main)await backfill(process.env.FP_PRIVATE_DIR,Number(process.argv[2]))
