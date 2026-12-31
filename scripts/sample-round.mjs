import {calendar,read,cycle,empty,ingest} from './free-round.mjs'
import {folder,urls,save} from './backfill.mjs'
import {join} from 'node:path'
import {readFileSync,existsSync} from 'node:fs'
import {setTimeout as pause} from 'node:timers/promises'
const dir=folder(process.env.FP_PRIVATE_DIR)
const week=Number(process.argv[2])
const {season,fixtures,boot}=await calendar()
if(season!==2026||week!==18)throw Error('Expected MW18')
const path=join(dir,'2026-18.json')
const state=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):empty(season,week)
if(!state.reviewOnly||state.week!==week||state.season!==season)throw Error('Wrong checkpoint')
const games=fixtures.filter(f=>f.event===week)
const now=Date.now()
await cycle(boot,games,state,[],read,now,{},null,false,async({work})=>{
  if(games.every(f=>f.finished)&&!state.timing)throw Error('Missing cutoff')
  const end=Math.min(state.timing?.cutoff??now,now)
  let ok=0,errors=0
  for(const w of work){
    if(state.sample?.[w.id])continue
    const done=[]
    for(const url of urls(w.tags[0],w.start,end)){
      await pause(800)
      try{
        const sky=url.startsWith('https://public.api.bsky.app/')
        const data=await read(url)
        const rows=sky?data.posts:data
        if(!Array.isArray(rows))throw Error()
        ingest(state,w.id,sky?'Bluesky':'Mastodon',rows,w.match,w.start,end)
        ok++
        done.push(new URL(url).host)
      }catch{errors++}
    }
    state.sample??={}
    state.sample[w.id]={now,done}
    save(path,state)
    console.log(JSON.stringify({fixture:w.id,ok,errors,links:state.items.length,originals:state.originals.length}))
  }
})
save(path,state)
