// The league and club used these tags in the linked December 2026 posts.
// Fixture tags below are generated separately, not represented as league endorsements.
export const officialTags=[
  {tag:'PremierLeague',source:'https://www.youtube.com/watch?v=q2NAxZXM52w'},
  {tag:'HCAFC',club:'HUL',source:'https://www.youtube.com/watch?v=_JlY8MIu0jE'},
  {tag:'HullCity',club:'HUL',source:'https://www.youtube.com/watch?v=_JlY8MIu0jE'},
]
export const fixtureTag=(home,away)=>home+away
const interval=15*60000
export function liveItems(state,now){
  const games=new Map((state.currentGames??[]).map(g=>[g.id,g]))
  if(!(now>=state.checked&&now-state.checked<interval))return []
  return state.items.filter(p=>{
    const g=games.get(p.fixture)
    return g&&g.active&&p.time>=g.start&&p.time<=state.checked&&now-p.time<interval&&
      state.players.some(r=>r.fixture===g.id&&r.id===p.player)&&
      (p.tags??[]).some(tag=>g.tags.includes(tag))
  }).sort((a,b)=>b.time-a.time)
}
export function tagsIn(text){
  return [...new Set(Array.from(text.matchAll(/(?:^|[^\p{L}\d_])#([a-z0-9_]{1,40})(?![\p{L}\d_])/giu),m=>m[1].toLowerCase()))]
}

// Inspect a small number of public originals linked from the free feeds.
// Never use the link observation time as the original post time.
import {reference} from './account-watch.mjs'
import {decodeSnowflakeDate} from '../src/lib/validate-x-url.ts'
import {setTimeout as pause} from 'node:timers/promises'

export async function creatorMentions(state,work,now,load,sleep=pause){
  const active=new Map(state.currentGames.filter(g=>g.active).map(g=>[g.id,g]))
  const leads=new Map()
  for(const o of [...state.originals,...state.accountRefs??[]]){
    const r=reference(o.url),g=active.get(o.fixture)
    if(!g||r?.platform!=='X'||!r.account||leads.has(r.id))continue
    const time=decodeSnowflakeDate(r.id.slice(2))?.getTime()
    if(!(time>=g.start&&time<=now&&now-time<interval))continue
    const url='https://x.com/'+r.account.profiles.X.handle+'/status/'+r.id.slice(2)
    leads.set(r.id,{time,url,fixture:g.id,name:r.account.name})
  }
  const rows=[]
  for(const lead of [...leads.values()].sort((a,b)=>b.time-a.time).slice(0,6)){
    try{
      await sleep(1000)
      const p=await load('https://publish.x.com/oembed?url='+encodeURIComponent(lead.url))
      if(p?.provider_name!=='X'||p.url?.toLowerCase()!==lead.url.toLowerCase()||
        p.author_url?.toLowerCase()!==lead.url.split('/status/')[0].toLowerCase())continue
      const body=p.html?.match(/<p\b[^>]*>([\s\S]*?)<\/p>/)?.[1]?.replace(/<[^>]*>/g,' ')
      const player=body&&work.find(w=>w.id===lead.fixture)?.match(body)
      if(player&&state.players.some(r=>r.fixture===lead.fixture&&r.id===player))rows.push({...lead,player})
    }catch(e){
      if(/401|403|429/.test(String(e)))break
    }
  }
  return rows
}
