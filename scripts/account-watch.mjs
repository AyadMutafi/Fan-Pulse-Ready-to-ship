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
    if(refs.length<1000&&!refs.some(o=>o.url===r.url))
      refs.push({fixture,url:r.url,observed:time})
  }
}

export function accountReport(state,now=Date.now()){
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
    return {...a,count,recent}
  }).sort((a,b)=>Number(b.recent)-Number(a.recent)||b.count-a.count||a.name.localeCompare(b.name,'en'))
  // Suggest repeated, distinct public references only. Never auto-trust an account.
  const suggestions=[...found].filter(([k])=>counts.get(k)>=2)
    .map(([k,r])=>[r.platform,r.handle,counts.get(k)]).sort((a,b)=>b[2]-a[2]).slice(0,20)
  return {rows,suggestions,matched:rows.reduce((n,a)=>n+a.count,0)}
}
