import {watchedX} from './account-watch.mjs'
// Aggregate-only audit. No author identifiers, comment text, DB writes or metered X endpoints.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {setTimeout as pause} from 'node:timers/promises'
import {calendar,read,timing} from './free-round.mjs'
import {lineup,historicalElements,isAnchor} from './history-discovery.mjs'
import {liveUrl} from '../src/lib/round-feeds.ts'
import {decodeSnowflakeDate} from '../src/lib/validate-x-url.ts'
import {attribute,reddit,redditEnabled,redditSession} from '../src/lib/social-week.ts'
import {hasEvidence} from '../src/lib/fan-rating.ts'

// Public match discussion leads only. Re-fetch the parent metadata from
// Reddit and recheck fixture, author, comment identity, time and removal flags.
export const mw17Threads={
  161:['1yu1jn2','1yu1kax'],162:['1yuvmv2','1yuvocp'],163:['1yv2ox6'],
  164:['1yu4t9x','1yu10x6'],165:['1yu4yv6','1yu4t31'],166:['1yu8a1j'],
  167:['1yu4y5n'],168:['1yuz5dt','1yuz5et'],169:['1yubojz'],170:['1yu4stl']
}

export async function auditRound(state,boot,games,rows,window,env={},load=read,now=Date.now()){
  if(state.reviewOnly!==true||!games.length||games.some(g=>g.event!==state.week))throw Error('Wrong round')
  if(!window&&games.every(g=>g.finished))throw Error('Final whistle missing')
  const end=Math.min(now,window?.cutoff??now)
  const roster=historicalElements(games,boot.elements)
  const played=new Set(),identified=new Set(),seen=new Set(),authors=new Set(),originals=new Set()
  const session=redditEnabled(env)?await redditSession(env):null
  const result={week:state.week,provisional:!window||end<window.cutoff,reddit:session?'enabled':'approval unavailable',
    comments:0,anchors:0,invalid:0,unavailable:0,embeds:0,xReview:0,redditReview:0}
  for(const g of games){
    const start=Date.parse(g.kickoff_time)
    if(!g.started||!(start<end))continue
    const players=lineup(g,roster,boot.teams,rows)
    players.forEach(p=>played.add(p.playerId))
    if(session){
      const clubs=[g.team_h,g.team_a].map(id=>boot.teams.find(t=>t.id===id).name)
      const posts=await reddit(session,clubs,start,end,state.season===2026&&state.week===17?mw17Threads[g.id]:[])
      result.comments+=posts.length
      for(const post of posts){
        const hit=attribute(post,players,start,end)
        if(!hit||seen.has(hit.id)||seen.has(hit.fingerprint)||authors.has(hit.player.playerId+':'+hit.post.authorKey))continue
        seen.add(hit.id);seen.add(hit.fingerprint)
        authors.add(hit.player.playerId+':'+hit.post.authorKey)
        identified.add(hit.player.playerId)
        result.redditReview++
      }
    }
    for(const row of state.originals.filter(x=>x.fixture===g.id)){
      const m=/^https:\/\/x\.com\/(\w{1,15})\/status\/(\d{15,20})$/.exec(row.url)
      if(!m||!hasEvidence(row.url)){result.invalid++;continue}
      if(isAnchor(row.url)||watchedX(m[1])){result.anchors++;continue}
      const time=decodeSnowflakeDate(m[2])?.getTime()
      if(!(time>=start&&time<end)||originals.has(m[2])){result.invalid++;continue}
      originals.add(m[2])
      if(load===read)await pause(1100)
      let embed
      try{embed=await load('https://publish.x.com/oembed?url='+encodeURIComponent(row.url))}
      catch(e){if(/429|403/.test(String(e)))throw e;result.unavailable++;continue}
      const text=embed?.html?.match(/<p\b[^>]*>([\s\S]*?)<\/p>/)?.[1]?.replace(/<[^>]+>/g,' ')
      if(!text||embed.provider_name!=='X'||embed.url!==row.url||
         embed.author_url?.toLowerCase()!=='https://x.com/'+m[1].toLowerCase()){result.invalid++;continue}
      result.embeds++
      // A linked original is not proof that the account is a supporter.
      if(attribute({text,time,url:row.url,author:m[1]},players,start,end))result.xReview++
    }
  }
  return {...result,played:played.size,target:Math.ceil(.8*played.size),redditSuggestedPlayers:identified.size}
}
if(import.meta.main){
  const week=Number(process.argv[2])
  if(!Number.isInteger(week)||week<1||week>38)throw Error('Expected matchweek')
  const {boot,fixtures,season}=await calendar()
  const dir=process.env.FP_PRIVATE_DIR||join(homedir(),'.fanpulse-review')
  const state=JSON.parse(readFileSync(join(dir,season+'-'+week+'.json'),'utf8'))
  if(state.season!==season||state.week!==week)throw Error('Mismatched checkpoint')
  const games=fixtures.filter(g=>g.event===week)
  const now=Date.now()
  const window=await timing(games,boot.teams,read,now)
  const rows=(await read(liveUrl(week))).elements
  console.log(await auditRound(state,boot,games,rows,window,process.env,read,now))
}
