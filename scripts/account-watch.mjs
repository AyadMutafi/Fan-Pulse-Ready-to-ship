// Public references found by existing free feeds. No profile crawling or ranking writes.
import inventory from './football-accounts.json' with {type:'json'}
import {decodeSnowflakeDate} from '../src/lib/validate-x-url.ts'

const key=(platform,handle)=>platform+'/'+handle.toLowerCase()
const byKey=new Map(inventory.flatMap(a=>Object.entries(a.profiles).map(([platform,p])=>[key(platform,p.handle),a])))
export const watchedX=handle=>byKey.has(key('X',handle))

export function reference(value){
  if(typeof value!=='string'||value.length>500)return
  const x=/^https:\/\/(?:www\.)?(?:twitter|x)\.com\/(\w{1,15})\/status\/(\d{17,20})(?:[?#].*)?$/i.exec(value)
  const fb=/^https:\/\/(?:(?:www|m)\.)?facebook\.com\/([a-z0-9.]{3,60})\/(posts|videos)\/([a-z0-9]{5,120})\/?(?:[?#].*)?$/i.exec(value)
  if(!x&&!fb)return
  const handle=(x??fb)[1].toLowerCase()
  if(['i','share','groups','watch','pages','events','reel','marketplace'].includes(handle))return
  if(x&&!decodeSnowflakeDate(x[2]))return
  const platform=x?'X':'Facebook'
  const url=x?'https://x.com/'+handle+'/status/'+x[2]:'https://www.facebook.com/'+handle+'/'+fb[2]+'/'+fb[3]
  return {handle,platform,url,account:byKey.get(key(platform,handle)),id:x?'x/'+x[2]:url}
}

export function observeLinks(state,fixture,post,start,end){
  const time=Date.parse(post?.created_at??post?.record?.createdAt)
  if(!(time>=start&&time<end))return
  const links=[]
  if(post.record){
    if(post.labels?.length||post.author?.labels?.length)return
    for(const facet of post.record.facets??[])for(const f of facet.features??[])if(f.uri)links.push(f.uri)
    links.push(post.record.embed?.external?.uri)
  }else{
    if(post.visibility!=='public'||post.sensitive||post.reblog||post.edited_at||post.account?.bot)return
    links.push(post.card?.url,...(String(post.content??'').match(/https:\/\/[^\s<>"']+/gi)??[]))
  }
  for(const value of links.slice(0,25)){
    const r=reference(value)
    if(!r)continue
    if(r.platform==='X'){
      const created=decodeSnowflakeDate(r.id.slice(2))?.getTime()
      if(!(created>=start&&created<end))continue
    }
    const refs=state.accountRefs??=[]
    // Keep the original handle spelling for the exact public embed URL
    // check. The inventory still compares normalized, case-insensitive keys.
    const url=r.platform==='X'?'https://x.com'+new URL(value).pathname:r.url
    if(refs.length<1000&&!refs.some(o=>o.url.toLowerCase()===r.url.toLowerCase()))
      refs.push({fixture,url,observed:time})
  }
}

export function accountReport(state,now=Date.now(),previous){
  const scores=priorities(state,now,previous)
  const seen=new Set(), found=new Map(), counts=new Map()
  for(const o of [...state.originals??[],...state.accountRefs??[]]){
    const r=reference(o.url)
    if(!r||seen.has(r.id))continue
    seen.add(r.id)
    const k=key(r.platform,r.handle)
    counts.set(k,(counts.get(k)??0)+1)
    if(!r.account)found.set(k,r)
  }
  const rows=inventory.map(a=>{
    const end=Date.parse(a.watchalong?.end)
    const recent=end<=now&&now-end<7*86400000
    const count=Object.entries(a.profiles).reduce((n,[p,r])=>n+(counts.get(key(p,r.handle))??0),0)
    return {...a,count,recent,priority:0,activity:0,mentions:0,replies:0,last:0,...scores.get(a.name)}
  }).sort((a,b)=>b.priority-a.priority||b.last-a.last||a.name.localeCompare(b.name,'en'))
  // Suggest repeated, distinct public references only. Never auto-trust an account.
  const suggestions=[...found].filter(([k])=>counts.get(k)>=2)
    .map(([k,r])=>[r.platform,r.handle,counts.get(k)]).sort((a,b)=>b[2]-a[2]).slice(0,20)
  return {rows,suggestions,matched:rows.reduce((n,a)=>n+a.count,0)}
}

// Discovery ordering only. Keep only IDs of items already admitted to the private
// checkpoint. A reply is to the public mirror, never assumed to be a native X reply.
function mirror(parent){
  const urls=[parent.p.card?.url,...(parent.p.content.match(/https:\/\/[^\s<>"']+/gi)??[])]
  const refs=urls.map(reference).filter(Boolean)
  if(new Set(refs.map(r=>r.id)).size!==1||!refs[0]?.account||refs[0].platform!=='X')return
  const root=refs[0]
  if(decodeSnowflakeDate(root.id.slice(2)).getTime()>parent.row.time)return
  return root
}

export function threadPriority(state,now,previous){
  const scores=priorities(state,now,previous)
  return parent=>{
    const root=mirror(parent)
    if(!root||decodeSnowflakeDate(root.id.slice(2)).getTime()<parent.w.start)return 0
    return scores.get(root.account.name)?.priority??0
  }
}

export function linkReplies(state,parent,replies){
  const root=mirror(parent)
  if(!root)return
  for(const p of replies){
    if(p.in_reply_to_id!==parent.p.id||p.account?.acct===parent.p.account.acct||
      p.account?.bot||p.visibility!=='public'||p.edited_at||p.sensitive||p.reblog)continue
    const item=state.items.find(i=>i.platform==='Mastodon'&&i.fixture===parent.w.id&&
      i.url===p.url&&i.time>=parent.row.time&&i.time===Date.parse(p.created_at))
    if(item&&!item.creatorRoot)item.creatorRoot=root.id
  }
}

const week=7*86400000
export function priorities(state,now,previous){
  const scores=new Map(),seen=new Set(),authors=new Set()
  const get=a=>{
    if(!scores.has(a.name))scores.set(a.name,{games:new Set(),players:new Set(),replies:0,last:0})
    return scores.get(a.name)
  }
  for(const a of inventory){
    const end=Date.parse(a.watchalong?.end)
    if(end<=now&&now-end<week){
      const row=get(a)
      row.games.add(a.watchalong.fixture)
      row.last=end
    }
  }
  for(const s of [state,previous]){
    if(!s||s.reviewOnly!==true||s.season!==state.season||
      (s!==state&&s.week!==state.week-1))continue
    const roots=new Map()
    for(const post of s.creatorHistory??[]){
      const r=reference(post.url),g=s.currentGames?.find(g=>g.id===post.fixture)
      if(!r?.account||r.platform!=='X'||!g||seen.has(r.id))continue
      const time=decodeSnowflakeDate(r.id.slice(2)).getTime()
      if(!(time>=g.start&&time<=post.checked&&post.checked-time<900000&&post.checked<=now&&now-time<week)||
        g.finish&&time>g.finish)continue
      if(post.player&&!s.players.some(p=>p.fixture===g.id&&p.id===post.player))continue
      seen.add(r.id)
      const row=get(r.account)
      row.games.add(g.id)
      row.last=Math.max(row.last,time)
      if(post.player){
        row.players.add(g.id+'/'+post.player)
        roots.set(r.id,{post,row,time})
      }
    }
    for(const i of s.items??[]){
      const root=roots.get(i.creatorRoot)
      if(!root||i.platform!=='Mastodon'||i.fixture!==root.post.fixture||i.player!==root.post.player||
        !(i.time>=root.time&&i.time<=now&&i.time-root.time<=86400000)||
        !['positive','negative'].includes(i.suggestion)||!i.author||authors.has(i.author))continue
      authors.add(i.author)
      root.row.replies++
      root.row.last=Math.max(root.row.last,i.time)
    }
  }
  return new Map([...scores].map(([name,r])=>[name,{
    activity:r.games.size,mentions:r.players.size,replies:r.replies,last:r.last,
    priority:Math.min(3,r.games.size)+2*Math.min(5,r.players.size)+3*Math.min(5,r.replies)
  }]))
}
