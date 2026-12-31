import {readFileSync} from 'node:fs'
import {setTimeout as pause} from 'node:timers/promises'
import {normalize} from './player-coverage.mjs'
import {read,decode} from './free-round.mjs'
import {urls} from './backfill.mjs'
import {postIdentity} from '../src/lib/fan-xi.ts'
import {globalPulse} from '../src/lib/global-pulse.ts'
import shortlist from '../src/lib/competition-leaders.json' with {type:'json'}
import reviewed from '../src/lib/global-reviewed.json' with {type:'json'}

const players=[...new Map(shortlist.competitions.flatMap(c=>c.players.map(p=>[p.id,p]))).values()]
const end=Date.parse(shortlist.asOf+'T00:00Z'), start=end-7*86400000
// Season-specific FPL identifiers verified against the fixture roster. A join
// counts discovery leads only. Never assign a namesake's posts by surname.
const ids={'795':'fpl-426','2947':'fpl-165','6965':'fpl-411','4916':'fpl-124'}
export async function census(state,request=read,delay=pause){
  if(state.reviewOnly!==true||state.week!==17||state.season!==2026)throw Error('Wrong checkpoint')
  const recognized=state.items.filter(x=>postIdentity(x.url))
  const rows=[]
  for(const player of players){
    const pool=new Set(state.items.filter(x=>ids[player.id]&&x.player===ids[player.id]&&x.time>=start&&x.time<end).map(x=>x.url))
    const attempts=[]
    const name=normalize(player.name)
    for(const url of urls(name.replaceAll(' ',''),start,end)){
      const source=new URL(url).hostname
      const sky=source==='public.api.bsky.app'
      const target=new URL(url)
      if(sky)target.searchParams.set('q','"'+player.name+'"')
      await delay(850)
      try{
        const data=await request(target.href)
        const list=sky?data.posts:data
        if(!Array.isArray(list))throw Error()
        for(const entry of list){
          const p=decode(sky?'Bluesky':'Mastodon',entry)
          if(!p||p.time<start||p.time>=end)continue
          const text=' '+normalize(p.text)+' '
          if(text.includes(' '+name+' ')||text.includes(' '+name.replaceAll(' ','')+' '))pool.add(p.url)
        }
        attempts.push(source)
      }catch{attempts.push(source+' failed')}
    }
    rows.push({player:player.name,attempts,links:pool.size,recognized:[...pool].filter(postIdentity).length,
      covered:globalPulse(shortlist,reviewed.filter(r=>r.player===player.id)).covered})
  }
  return {asOf:shortlist.asOf,checked:state.items.length,recognized:recognized.length,rows}
}
if(import.meta.main)console.log(JSON.stringify(await census(JSON.parse(readFileSync(process.argv[2]))),null,2))
