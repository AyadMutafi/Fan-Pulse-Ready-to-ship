import {ownWords} from './supporter-forums.mjs'
const api='https://public.api.bsky.app/xrpc/app.bsky.feed.'
const italy='https://www.milanworld.net'
// Discovery leads only. A handle or a forum locale cannot verify identity or language.
const feeds=[
  ['lamediainglesa.bsky.social'],['arseargentina.bsky.social','ARS'],['lfcespanol.bsky.social','LIV'],
  ['lfcarabic.bsky.social','LIV'],['arsenali.bsky.social','ARS'],['mrarsenal.bsky.social','ARS'],
  ['arseblog.com','ARS',true],['mancity.com','MCI',true]
]
export function italianReplies(html,firstPage=true){
  const posts=html.split('data-content="post-')
  if(posts.length<2)throw Error('Missing posts')
  const replies=[]
  // First page starts with the article, never use it as a reaction.
  for(const part of posts.slice(firstPage?2:1)){
    const block=part.split('</article>')[0]
    if(/message-lastEdit|message--deleted|message--moderated|dateModified/i.test(block))continue
    const id=block.match(/^(\d+)"/)?.[1]
    const author=block.match(/data-user-id="([1-9]\d*)"/)?.[1]
    const stamp=block.match(/message-attribution-main[^]*?<time[^>]+data-time="(\d{10})"/)?.[1]
    const text=ownWords(block.match(/<div class="bbWrapper">([^]*?)<div class="js-selectToQuoteEnd"/)?.[1])
    if(id&&author&&stamp&&/\p{L}/u.test(text))
      replies.push({url:italy+'/posts/'+id+'/',time:Number(stamp)*1000,author,text})
  }
  return replies
}
export async function clubReplies(work,end,load,now,decode,accept){
  if(!work.length)return {}
  const start=Math.min(...work.map(w=>w.start))
  const stats={}
  for(const key of ['ClubFeeds','ArabicTags','MilanWorld']){
    const stat=stats[key]={selected:true,ok:0,failed:0,received:0,threads:0,byLanguage:{},postMatch:0,unassigned:0}
    const seen=new Set()
    async function get(url){
      const data=await load(url)
      stat.ok++
      stat.lastSuccess=now
      return data
    }
    function add(raw,code){
      const platform=key==='ClubFeeds'?'Bluesky':key==='ArabicTags'?'Mastodon':key
      const row=decode(platform,raw)
      if(!row||!(row.time>=start&&row.time<end)||seen.has(row.url))return
      const lang=String(row.language??'').split('-')[0].toLowerCase()
      if(platform==='Mastodon'&&lang!=='ar')return
      if(platform==='Bluesky'&&!['es','ar','it'].includes(lang))return
      seen.add(row.url)
      stat.received++
      stat.byLanguage[lang||'unknown']=(stat.byLanguage[lang||'unknown']??0)+1
      const games=work.filter(w=>w.start<=row.time&&(!code||w.codes.includes(code))&&w.match(row.text))
      if(games.length!==1){stat.unassigned++;return}
      if(row.time>=games[0].finish)stat.postMatch++
      accept(games[0],platform,raw)
    }
    try{
      if(key==='ArabicTags'){
        const tags={MCI:'مانشستر_سيتي',MUN:'مانشستر_يونايتد',LIV:'ليفربول',ARS:'أرسنال',CHE:'تشيلسي',TOT:'توتنهام'}
        for(const [code,tag] of Object.entries(tags)){
          if(!work.some(w=>w.codes.includes(code)))continue
          const url='https://mastodon.social/api/v1/timelines/tag/'+encodeURIComponent(tag)+'?limit=40&max_id='+(BigInt(end)<<16n)
          for(const status of await get(url))add(status,code)
        }
      }else if(key==='MilanWorld'){
        const index=await get(italy+'/forums/la-premier-league.78/')
        const links=[...index.matchAll(/href="(\/threads\/[a-z0-9-]+\.\d+\/)latest"[^>]*><time[^>]+datetime="([^"]+)"/g)]
        if(!links.length)throw Error('Missing topics')
        for(const [,path] of links.filter(m=>Date.parse(m[2])>=start).slice(0,4)){
          const html=await get(italy+path)
          for(const row of italianReplies(html))add(row)
          stat.threads++
          if(html.includes('href="'+path+'page-2"'))
            for(const row of italianReplies(await get(italy+path+'page-2'),false))add(row)
        }
      }else{
        for(const [handle,code,fallback] of feeds){
          const data=await get(api+'getAuthorFeed?actor='+handle+'&limit=100&filter=posts_no_replies')
          const roots=[]
          for(const {post:p,reason} of data.feed){
            const row=decode('Bluesky',p)
            if(reason||!row||p.author.handle!==handle||p.record.reply||row.time<start||!(row.time<end))continue
            if(!fallback)add(p,code)
            if(p.replyCount>0)roots.push(p)
          }
          for(const root of roots.sort((a,b)=>b.replyCount-a.replyCount).slice(0,3)){
            const {thread}=await get(api+'getPostThread?uri='+encodeURIComponent(root.uri)+'&depth=1&parentHeight=0')
            if(thread?.post?.uri!==root.uri)continue
            stat.threads++
            for(const {post} of thread.replies??[]){
              if(post?.record?.reply?.parent?.uri===root.uri&&post.author.did!==root.author.did&&
                Date.parse(post.record.createdAt)>=Date.parse(root.record.createdAt))add(post,code)
            }
          }
        }
      }
    }catch(e){
      stat.failed++
      stat.error=/^HTTP \d{3}$/.test(e.message)?e.message:'unavailable'
    }
  }
  return stats
}
