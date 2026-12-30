import {ownWords} from './supporter-forums.mjs'

// These two public supporter boards use different post URL formats.
const forums={
  Forest:{club:'NFO',root:'https://www.forestforum.co.uk/index.php?',index:'forums/forest-banter.6/'},
  Glory:{club:'TOT',root:'https://glory-glory.co.uk/',index:'forums/spurs-news-views.2/'},
}
export function forumReply(key,row){
  const root=forums[key]?.root
  if(!root||!row?.url?.startsWith(root+'posts/')||!/^\d+\/$/.test(row.url.slice(root.length+6)))return
  if(row.author&&typeof row.text==='string')return row
}
export function replies(key,html){
  const parts=html.split('data-content="post-')
  if(parts.length<2)throw Error('Missing posts')
  const rows=[]
  for(const part of parts.slice(1)){
    const block=part.split('<div class="js-selectToQuoteEnd"')[0]
    if(!part.includes('class="js-selectToQuoteEnd"')||/message-lastEdit|message--deleted|message--moderated|dateModified/i.test(part))continue
    const id=block.match(/^(\d+)"/)?.[1]
    const author=block.match(/data-user-id="([1-9]\d*)"/)?.[1]
    const stamp=block.match(/message-attribution-main[^]*?<time[^>]+data-timestamp="(\d{10})"/)?.[1]
    const marker='<div class="bbWrapper">'
    const text=ownWords(block.includes(marker)?block.slice(block.indexOf(marker)+marker.length):'')
    const url=forums[key].root+'posts/'+id+'/'
    if(id&&block.includes('itemid="'+url+'"')&&author&&stamp&&/\p{L}/u.test(text))
      rows.push({url,author,time:Number(stamp)*1000,text})
  }
  return rows
}
export async function scanThreads(work,end,load,now,accept,deep=false){
  const stats={}
  for(const [key,{root,club,index}] of Object.entries(forums)){
    const w=work.find(g=>g.codes.includes(club))
    const stat=stats[key]={selected:!!w,ok:0,failed:0,threads:0,received:0}
    if(!w)continue
    async function get(url){
      const html=await load(url)
      if(typeof html!=='string'||html.length>1500000)throw Error('Unexpected page')
      stat.ok++
      stat.lastSuccess=now
      return html
    }
    function error(err){
      stat.failed++
      stat.error=/^HTTP \d{3}$/.test(err.message)?err.message:'unavailable'
      return /^HTTP (401|403|429)$/.test(stat.error)
    }
    try{
      const listing=await get(root+index)
      const names=w.names.map((n,i)=>({TOT:'tottenham',MUN:'manchesterunited',MCI:'manchestercity'}[w.codes[i]]??n.toLowerCase()))
      const links=[...listing.matchAll(/href="\/(?:index\.php\?)?(threads\/[a-z0-9-]+\.\d+\/)"/g)]
      const paths=new Set(links.map(m=>m[1]).filter(path=>names.every(n=>path.replaceAll('-','').includes(n))))
      if(paths.size!==1)continue
      const url=root+[...paths][0]
      const page1=await get(url)
      const last=Math.max(1,...Array.from(page1.matchAll(/page-(\d{1,4})">\d+</g),m=>Number(m[1])))
      stat.threads++
      for(let i=last;i>Math.max(0,last-(deep?45:2));i--){
        try{
          const rows=replies(key,i===1?page1:await get(url+'page-'+i))
          for(const row of rows)if(row.time>=w.start&&row.time<end){
            stat.received++
            accept(w,key,row)
          }
          if(rows.some(r=>r.time<w.start))break
        }catch(e){if(error(e)||stat.failed>=10)break}
      }
    }catch(e){error(e)}
  }
  return stats
}
