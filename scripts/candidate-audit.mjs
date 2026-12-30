// Verification of discovery records only. No ballot, publishing or DB imports.
import {createHash} from 'node:crypto'
import {setTimeout as pause} from 'node:timers/promises'
import {postIdentity} from '../src/lib/fan-xi.ts'
import {cycle,empty,decode,read} from './free-round.mjs'
import {normalize} from './player-coverage.mjs'
import {eventUpdate} from './epl-feeds.mjs'
import {targetOpinion} from './target-opinion.mjs'
import {localModel} from './football-ml/match-review.mjs'

const digest=text=>createHash('sha256').update(text).digest('hex')
const uriFor=url=>{
  const m=/^https:\/\/bsky\.app\/profile\/(did:plc:[a-z2-7]{24})\/post\/([a-z0-9]{1,64})$/.exec(url)
  return m?'at://'+m[1]+'/app.bsky.feed.post/'+m[2]:null
}
export const fingerprint=s=>digest(JSON.stringify([s.season,s.week,s.timing?.cutoff,s.signature,
  s.items.map(({url,player,fixture,platform,time,hash,contentHash,author,language})=>
    [url,player,fixture,platform,time,hash,contentHash,author,language])]))

// Never fetch a supplied URL. Build fixed AppView queries from canonical IDs.
// Match by returned identity, not by array position. Missing posts stay unresolved.
export async function resolveBluesky(items,load=read){
  const ids=[...new Set(items.filter(x=>x.platform==='Bluesky').map(x=>uriFor(x.url)).filter(Boolean))]
  const found=new Map(),excluded=new Set()
  let failures=0,requests=0
  for(let i=0;i<ids.length;i+=25){
    const batch=ids.slice(i,i+25)
    const params=new URLSearchParams(batch.map(uri=>['uris',uri]))
    try{
      if(load===read)await pause(900)
      requests++
      const data=await load('https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts?'+params)
      if(!Array.isArray(data?.posts))throw Error('Bad response')
      for(const post of data.posts){
        if(!batch.includes(post?.uri))continue
        const row=decode('Bluesky',post)
        if(!row||post.record?.$type!=='app.bsky.feed.post')continue
        if(post.author?.labels?.length){excluded.add(row.url);continue}
        found.set(row.url,found.has(row.url)?null:{...row,indexed:Date.parse(post.indexedAt)})
      }
    }catch(e){
      failures++
      if(/^HTTP (401|403|429)$/.test(e.message)||failures>=3)break
    }
  }
  return {found,excluded,requests,failures}
}

export function inspect(item,row,w,cutoff,season,week){
  if(!row||item.url!==row.url||!row.url.startsWith('https://'))return 'unresolved'
  if(!w||w.id!==item.fixture||!Number.isFinite(cutoff)||!(row.time>=w.start&&row.time<cutoff))return 'outside window'
  if(item.time!==row.time||item.author!==digest([season,week,item.platform,row.author].join('/')))return 'identity changed'
  if(item.hash!==digest(normalize(row.text))||item.contentHash&&item.contentHash!==digest(row.text))return 'content changed'
  if(eventUpdate(row.text)||w.match(row.text)!==item.player)return 'target unclear'
  if(item.platform==='Bluesky'&&!(row.indexed>=w.start&&row.indexed<cutoff))return 'index time unconfirmed'
  return item.contentHash?'matched':'normalized only'
}

export async function verifyCheckpoint(input,boot,games,{now=Date.now(),load=read,modelDir,extra={}}={}){
  if(input.reviewOnly!==true||!Array.isArray(input.items)||!Number.isInteger(input.week)||
    !Number.isFinite(input.timing?.cutoff)||input.timing.cutoff>now)throw Error('Closed round required')
  const has=name=>input.items.some(x=>x.platform===name)
  const platforms=[]
  if(has('Mastodon'))platforms.push('Mastodon')
  if(['Lemmy','ForumSCP','MilanWorld','LePhoceen','ForosACB'].some(has))platforms.push('Communities')
  if(has('Forest')||has('Glory'))platforms.push('EPLThreads')
  if(has('Brighton'))platforms.push('Brighton')
  let context
  // Rebuild appearance lists and timing independently. No reuse of stored timing
  // or source rows. Re-read supported threads with the discovery parsers.
  const replay=await cycle(boot,games,empty(input.season,input.week),platforms,load,now,extra,null,true,
    c=>{context=c})
  if(!replay.timing||replay.pending.length||context.work.length!==games.length||!replay.players.length||
    replay.timing.cutoff!==input.timing.cutoff||replay.signature!==input.signature)throw Error('Round changed or incomplete')
  const {found,excluded,requests,failures}=await resolveBluesky(input.items,load)
  const infer=modelDir?await localModel(modelDir):null
  const other=new Map(replay.items.filter(x=>x.platform!=='Bluesky').map(x=>[x.url,x]))
  const seen=new Set(),copies=new Set(),authors=new Set()
  const rows=[]
  for(const item of input.items){
    const {url,player,platform,fixture}=item
    const w=context.work.find(w=>w.id===fixture)
    const key=player+'|'+item.author
    const result={platform,player,status:'unresolved',suggestion:'review'}
    rows.push(result)
    if(seen.has(url)||copies.has(item.hash)||authors.has(key)){result.status='duplicate';continue}
    seen.add(url)
    let text
    if(platform==='Bluesky'){
      if(excluded.has(url)){result.status='account label';continue}
      const row=found.get(url)
      result.status=inspect(item,row,w,replay.timing.cutoff,input.season,input.week)
      text=row?.text
    }else{
      const second=other.get(url)
      if(!second||second.platform!==platform)continue
      if(second.time!==item.time||second.author!==item.author){result.status='identity changed';continue}
      if(second.player!==player||second.fixture!==fixture){result.status='target changed';continue}
      if(second.hash!==item.hash||item.contentHash&&second.contentHash!==item.contentHash){result.status='content changed';continue}
      text=context.textOf(second)
      if(!text)continue
      result.status=item.contentHash?'matched':'normalized only'
    }
    if(!['matched','normalized only'].includes(result.status))continue
    copies.add(item.hash)
    authors.add(key)
    // A source match does not establish sentiment, supporter identity, or gate eligibility.
    result.allowlisted=!!postIdentity(url)
    Object.assign(result,await targetOpinion(text,item,w,infer))
  }
  const confirmed=rows.filter(r=>r.allowlisted!==undefined)
  const suggested=confirmed.filter(r=>['positive','negative'].includes(r.suggestion))
  const players=rs=>new Set(rs.map(r=>r.player)).size
  const participants=new Set(replay.players.map(p=>p.id)).size
  const sources=Object.fromEntries([...new Set(rows.map(x=>x.platform))].map(k=>[k,{
    candidates:rows.filter(x=>x.platform===k).length,matched:confirmed.filter(x=>x.platform===k).length,
    suggested:suggested.filter(x=>x.platform===k).length}]))
  return {reviewOnly:true,version:1,fingerprint:fingerprint(input),checked:now,model:!!infer,
    participants,target:Math.ceil(participants*.8),links:rows.length,matched:confirmed.length,
    excludedAccounts:rows.filter(x=>x.status==='account label').length,
    normalizedOnly:confirmed.filter(x=>x.status==='normalized only').length,
    matchedPlayers:players(confirmed),suggestions:suggested.length,suggestedPlayers:players(suggested),
    allowlistedPlayers:players(confirmed.filter(r=>r.allowlisted)),sources,requests,failures,
    replayFailures:Object.values(replay.sources).reduce((n,x)=>n+(x.failed||0),0),rows}
}
