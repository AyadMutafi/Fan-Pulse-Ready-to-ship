import {ownWords} from './supporter-forums.mjs'
const host='https://www.northstandchat.com'
export function brightonRows(html,path){
  const rows=[]
  if(!/^\/threads\/[a-z0-9-]+\.\d+\/$/.test(path))return rows
  for(const part of html.split('data-content="post-').slice(1)){
    const block=part.split('class="js-selectToQuoteEnd"')[0]
    const id=block.match(/^(\d+)"/)?.[1]
    const author=block.match(/data-user-id="([1-9]\d*)"/)?.[1]
    const time=Number(block.match(/message-attribution-main[^]*?<time[^>]+data-time="(\d{10})"/)?.[1])*1000
    const text=ownWords(block.split('<div class="bbWrapper">')[1]?.split('</article>')[0])
    if(!id||!author||!time||!text||!block.includes('href="'+path+'post-'+id+'"')||
      !part.includes('class="js-selectToQuoteEnd"')||/message-lastEdit|message--deleted|message--moderated|dateModified/i.test(part))continue
    const parents=[...block.matchAll(/<blockquote[^>]*data-source="post: (\d+)"/g)]
    const parent=parents.length===1?host+path+'post-'+parents[0][1]:undefined
    rows.push({time,author,text,parent,url:host+path+'post-'+id})
  }
  return rows
}
export const brightonPost=p=>/^https:\/\/www\.northstandchat\.com\/threads\/[a-z0-9-]+\.\d+\/post-\d+$/.test(p?.url)&&p.author&&typeof p.text==='string'
const stats=()=>({selected:true,ok:0,failed:0,threads:0,received:0})
export async function brighton(work,end,load,accept,deep=false){
  const stat=stats(),w=work.find(g=>g.codes.includes('BHA'))
  if(!w)return {...stat,selected:false}
  const threadRows=new Map()
  const i=w.codes.findIndex(c=>c!=='BHA')
  const aliases=[w.names[i].toLowerCase(),...({TOT:['spurs','tottenham'],MUN:['manutd'],MCI:['mancity']}[w.codes[i]]??[])]
  try{
    const index=await load(host+'/forums/the-big-board.20/')
    stat.ok++
    const paths=new Set(Array.from(index.matchAll(/href="(\/threads\/[a-z0-9-]+\.\d+\/)(?:page-\d+)?"/g),m=>m[1]))
    for(const path of [...paths].filter(path=>aliases.some(n=>path.replaceAll('-','').includes(n))&&
      (/brighton.*official-match-thread|official-match-thread.*brighton/.test(path)||path.startsWith('/threads/motm-'))).slice(0,2)){
      const pages=index.split('href="'+path).slice(1).map(x=>Number(x.match(/^page-(\d{1,3})"/)?.[1]??1))
      const last=Math.max(1,...pages)
      stat.threads++
      for(let page=last;page>Math.max(0,last-(deep?45:3));page--){
        const html=await load(host+path+(page===1?'':'page-'+page))
        if(!html.includes('data-content="post-'))throw Error('Missing posts')
        const posts=brightonRows(html,path)
        stat.ok++
        for(const p of posts)if(p.time>=w.start&&p.time<end){threadRows.set(p.url,p)}
        if(posts.some(p=>p.time<w.start))break
      }
    }
  }catch(e){stat.failed++;stat.error=/^HTTP \d{3}$/.test(e.message)?e.message:'unavailable'}
  stat.received=threadRows.size
  stat.replies=0
  for(const p of threadRows.values()){
    const root=threadRows.get(p.parent)
    if(root&&root.time<=p.time&&root.author!==p.author){
      stat.replies++
      p.forumReply=true
    }
    accept(w,'Brighton',[p])
  }
  return stat
}

// Sample public threads from the fixture's own discovery pool. Never request
// arbitrary checkpoint URLs. Require an exact direct parent and repeat player.
export async function communityReplies(work,state,end,load,decode,accept){
  const stat=stats()
  const ids=new Set()
  for(const w of work){
    const roots=state.items.filter(i=>i.fixture===w.id&&i.platform==='Bluesky'&&!i.directReply)
    const slot=Math.floor(end/900000)*4
    const sample=Array.from({length:Math.min(25,roots.length)},(_,n)=>roots[(slot+n)%roots.length])
    if(!sample.length)continue
    const pool=new Map()
    for(const item of sample){
      const m=/^https:\/\/bsky\.app\/profile\/(did:plc:[a-z2-7]{24})\/post\/([a-z0-9]{1,64})$/.exec(item.url)
      if(m)pool.set('at://'+m[1]+'/app.bsky.feed.post/'+m[2],item)
    }
    if(!pool.size)continue
    let ranked
    try{
      const params=new URLSearchParams([...pool.keys()].map(uri=>['uris',uri]))
      const result=await load('https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts?'+params)
      ranked=(result.posts??[]).filter(p=>pool.has(p.uri)&&!p.author?.labels?.length&&!p.labels?.length&&p.replyCount>0)
        .sort((a,b)=>b.replyCount-a.replyCount).slice(0,4)
      stat.ok++
    }catch(e){
      stat.failed++
      if(/^HTTP (401|403|429)$/.test(e.message)||stat.failed>=3)return stat
      continue
    }
    for(const {uri} of ranked){
      const item=pool.get(uri)
      try{
        const {thread}=await load('https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?depth=1&parentHeight=0&uri='+encodeURIComponent(uri))
        stat.ok++
        const root=decode('Bluesky',thread?.post)
        if(!root||root.url!==item.url||thread.post.author.labels?.length||root.time!==item.time||w.match(root.text)!==item.player)continue
        stat.threads++
        for(const {post} of (thread.replies??[]).slice(0,50)){
          const row=decode('Bluesky',post)
          if(!row||post.author.labels?.length||post.record.reply?.parent?.uri!==uri||
            row.author===root.author||!(row.time>=root.time&&row.time<end)||ids.has(row.url))continue
          ids.add(row.url)
          stat.received++
          if(w.match(row.text)!==item.player)continue
          accept(w,'Bluesky',[post])
          const hit=state.items.find(i=>i.fixture===w.id&&i.url===row.url&&i.player===item.player)
          if(hit)hit.directReply=true
        }
      }catch(e){
        stat.failed++
        if(/^HTTP (401|403|429)$/.test(e.message)||stat.failed>=3)return stat
      }
    }
  }
  return stat
}
