// Private discovery only. One search per distinct shortlisted player. No metered fallback.
import {redditEnabled,redditSession} from '../src/lib/social-week.ts'
import data from '../src/lib/competition-leaders.json' with {type:'json'}
import {setTimeout as pause} from 'node:timers/promises'
import {normalize} from './player-coverage.mjs'
import {targetOpinion} from './target-opinion.mjs'
import {reviewLanguage} from './epl-feeds.mjs'
import {homedir} from 'node:os'
import {join,resolve,sep} from 'node:path'
import {mkdirSync,realpathSync,writeFileSync} from 'node:fs'

export async function searchShortlist(env,request=fetch,sleep=pause){
  const roster=[...new Map(data.competitions.flatMap(c=>c.players.map(p=>[p.id,p]))).values()]
  if(!redditEnabled(env))return {players:roster.length,status:'approval unavailable',leads:[]}
  const headers=await redditSession(env)
  const end=Date.parse(data.asOf+'T00:00:00Z')
  const start=end-7*86400000
  const get=async path=>{
    await sleep(1500)
    const r=await request('https://oauth.reddit.com/r/soccer/'+path,{headers,redirect:'error',signal:AbortSignal.timeout(15000)})
    if(!r.ok)throw Error('Reddit unavailable '+r.status)
    return r.json()
  }
  const aliases=Object.fromEntries(roster.map(p=>[p.id,[normalize(p.name)]]))
  const match=text=>{
    const hits=roster.filter(p=>(' '+normalize(text)+' ').includes(' '+aliases[p.id][0]+' '))
    return hits.length===1?hits[0].id:null
  }
  const leads=[]
  for(const p of roster){
    const query=new URLSearchParams({q:'"'+p.name+'"',restrict_sr:'1',sort:'new',limit:'10',raw_json:'1'})
    const result=await get('search?'+query)
    const thread=result.data.children.map(c=>c.data).find(t=>t.subreddit==='soccer'&&/^[a-z0-9]+$/.test(t.id)&&
      t.created_utc*1000>=start&&t.created_utc*1000<end&&match(t.title)===p.id)
    if(!thread)continue
    const page=await get('comments/'+thread.id+'?sort=top&limit=100&raw_json=1')
    const queue=[...page[1].data.children]
    for(const item of queue){
      if(item.kind!=='t1')continue
      const c=item.data
      if(c.replies?.data?.children)queue.push(...c.replies.data.children)
      if(c.link_id!=='t3_'+thread.id||c.subreddit!=='soccer'||!c.author||/^(?:\[deleted\]|automoderator)$|bot$/i.test(c.author)||
        !/^[a-z0-9]+$/.test(c.id)||c.edited!==false||c.removed_by_category||!Number.isSafeInteger(c.created_utc)||
        c.created_utc*1000<start||c.created_utc*1000>=end||typeof c.body!=='string'||match(c.body)!==p.id)continue
      const {suggestion}=await targetOpinion(c.body,{player:p.id,language:reviewLanguage(c.body)},{match,aliases})
      leads.push({player:p.id,url:'https://www.reddit.com/r/soccer/comments/'+thread.id+'/comment/'+c.id+'/',suggestion})
    }
  }
  return {players:roster.length,status:'review only',leads}
}
if(import.meta.main){
  const {players,status,leads}=await searchShortlist(process.env)
  if(leads.length){
    const dir=resolve(process.env.FP_PRIVATE_DIR||join(homedir(),'.fanpulse-review'))
    mkdirSync(dir,{recursive:true,mode:0o700})
    if((realpathSync(dir)+sep).startsWith(realpathSync(new URL('../',import.meta.url))+sep))throw Error('Use private storage')
    writeFileSync(join(dir,'global-'+data.asOf+'-'+Date.now()+'.json'),JSON.stringify(leads),{flag:'wx',mode:0o600})
  }
  console.log({players,status,links:leads.length})
}
