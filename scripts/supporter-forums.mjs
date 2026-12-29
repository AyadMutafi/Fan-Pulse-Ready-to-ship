// Fixed public EPL threads only. Forum locale is a hint, never a per-post label.
const roots={
  LePhoceen:'https://forum.lephoceen.fr/threads/europe-angleterre-premier-league-2025-2026.79174/',
  ForosACB:'https://foros.acb.com/forum/index.php?thread/507910-ho-premier-league-2023-2024/'
}
export function forumLink(key,id){
  if(!Object.hasOwn(roots,key)||!/^\d{1,12}$/.test(id))return
  return key==='LePhoceen'?'https://forum.lephoceen.fr/posts/'+id+'/':roots[key]+'&postID='+id+'#post'+id
}
export function isForumRow(key,row){
  const id=row?.url?.match(/(?:posts\/|#post)(\d+)\/?$/)?.[1]
  return !!id&&row.url===forumLink(key,id)&&typeof row.text==='string'&&!!row.author
}
export function ownWords(body){
  if(!body||/messageUserConsent|<script|<iframe/i.test(body))return ''
  const stack=[]
  let out=''
  for(const token of body.match(/<[^>]*>|[^<]+/g)??[]){
    const tag=token.match(/^<(\/?)(blockquote|aside|a)\b/i)
    if(tag){
      if(!tag[1])stack.push(tag[2])
      else if(stack.pop()!==tag[2])return ''
    }else if(!stack.length)out+=token.startsWith('<')?' ':token
  }
  if(stack.length)return ''
  return out.replace(/&#0*39;|&apos;/gi,"'").replace(/&(?:#?\w+);|https?:\/\/\S+/g,' ').replace(/\s+/g,' ').trim()
}
export function parseForum(key,html){
  const fr=key==='LePhoceen'
  const chunks=html.split(fr?/<li id="post-/:/<article class="wbbPost /).slice(1)
  if(!chunks.length)throw Error('Unexpected forum layout')
  const rows=[]
  for(const chunk of chunks){
    const block=chunk.split(fr?'<div class="messageMeta':'</article>')[0]
    if(/lastEdit|messageLastEdit|dateModified|messageEditHistory|messageDeleted/i.test(chunk))continue
    const id=fr?chunk.match(/^(\d+)"/)?.[1]:block.match(/data-object-id="(\d+)" data-object-type="com.woltlab.wbb.likeablePost"/)?.[1]
    const author=fr?block.match(/href="members\/[^"]+\.(\d+)\/" class="username"/)?.[1]:block.match(/data-user-id="(\d+)"/)?.[1]
    const stamp=fr?chunk.match(/class="datePermalink"><abbr class="DateTime" data-time="(\d{10})"/)?.[1]:
      block.match(/itemprop="datePublished" content="([^"]+(?:Z|[+-]\d\d:\d\d))"/)?.[1]
    const time=fr?Number(stamp)*1000:Date.parse(stamp)
    const body=fr?block.match(/<blockquote class="messageText [^"]*">([\s\S]*?)<div class="messageTextEndMarker"/)?.[1]:
      block.match(/<div class="messageText" itemprop="text">([\s\S]*?)<footer class="messageFooter"/)?.[1]
    const text=ownWords(body)
    if(!id||!Number(author)||!Number.isFinite(time)||!/[\p{L}]/u.test(text))continue
    rows.push({url:forumLink(key,id),author,time,text})
  }
  return rows
}
export async function scanForums(work,end,load,now,accept){
  const stats={}
  if(!work.length)return stats
  const start=Math.min(...work.map(w=>w.start))
  for(const [key,root] of Object.entries(roots)){
    const fr=key==='LePhoceen'
    const stat=stats[key]={selected:true,ok:0,failed:0,received:0,threads:0,byLanguage:{},postMatch:0,unassigned:0}
    const seen=new Set()
    try{
      const get=async url=>{
        const html=await load(url)
        if(typeof html!=='string'||html.length>2000000)throw Error('Invalid response')
        stat.ok++
        stat.lastSuccess=now
        return html
      }
      const index=await get(root)
      const last=Number(index.match(fr?/data-last="(\d{1,6})"/:/<woltlab-core-pagination\s+page="1"\s+count="(\d{1,6})"/)?.[1])
      if(!last)throw Error('Pagination missing')
      for(let page=last;page>Math.max(0,last-5);page--){
        const html=page===1?index:await get(root+(fr?'page-':'&pageNo=')+page)
        const rows=parseForum(key,html)
        stat.threads=1
        for(const row of rows){
          if(row.time<start||row.time>=end||seen.has(row.url))continue
          seen.add(row.url)
          stat.received++
          stat.byLanguage.unknown=stat.received
          const matches=work.filter(w=>row.time>=w.start&&w.match(row.text))
          if(matches.length!==1){stat.unassigned++;continue}
          const [w]=matches
          if(row.time>=w.finish)stat.postMatch++
          accept(w,key,row)
        }
        if(rows.some(row=>row.time<start))break
      }
    }catch(e){
      stat.failed++
      stat.error=/^HTTP \d{3}$/.test(e.message)?e.message:'unavailable'
    }
  }
  return stats
}
