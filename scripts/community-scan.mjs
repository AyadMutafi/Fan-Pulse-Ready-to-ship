// Review only. No raw comments, handles or credentials stored.
const queries=['Premier League','championnat anglais','liga inglesa','campeonato inglês',
  'campionato inglese','lliga anglesa','campionatul englez','الدوري الإنجليزي']
const api='https://lemmy.world/api/v3/'
const forum='https://www.forumscp.com'
const topic=83262 // Futebol Inglês - Parte 3
const date=t=>new Date(t).toISOString().slice(0,10)
const id=n=>Number.isSafeInteger(n)&&n>0
const aliases={TOT:['tottenham','spurs'],MUN:['manchesterunited','manunited'],MCI:['manchestercity'],
  ARS:['ارسنال','أرسنال'],LIV:['ليفربول'],CHE:['تشيلسي']}
function clubs(w,text){
  const s=text.toLowerCase().replace(/[\s.-]/g,'')
  return w.codes.filter((code,i)=>[w.names[i],...aliases[code]??[]].some(t=>t&&s.includes(t.toLowerCase()))).length
}
export async function communities(work,end,load,now,accept){
  const stats={}
  if(!work.length)return stats
  const start=Math.min(...work.map(w=>w.start))
  for(const source of ['Lemmy','ForumSCP']){
    const stat=stats[source]={selected:true,ok:0,failed:0,received:0,threads:0,byLanguage:{},postMatch:0}
    const seen=new Set()
    const get=async url=>{
      const data=await load(url)
      stat.ok++
      stat.lastSuccess=now
      return data
    }
    function add(row,context=''){
      if(!row.text.trim()||seen.has(row.url)||!(row.time>=start&&row.time<end))return
      seen.add(row.url)
      const matches=work.filter(w=>row.time>=w.start&&(clubs(w,context)===2||
        clubs(w,row.text)>0||source==='ForumSCP'&&w.match(row.text)))
      if(matches.length!==1)return
      const w=matches[0]
      stat.received++
      if(row.time>=w.finish)stat.postMatch++
      const lang=row.language??'unknown'
      stat.byLanguage[lang]=(stat.byLanguage[lang]??0)+1
      accept(w,source,row)
    }
    try{
      if(source==='Lemmy'){
        const langs=new Map((await get(api+'site')).all_languages.map(l=>[l.id,l.code]))
        function readComments(data,root){
          for(const {comment:c,creator,post,community} of data.comments){
            if(!id(c.id)||!id(creator.id)||creator.bot_account||creator.deleted||c.deleted||c.removed||c.updated||
              post.deleted||post.removed||post.nsfw||community.nsfw||community.removed||community.deleted||
              c.creator_id!==creator.id||c.post_id!==post.id||root&&post.id!==root)continue
            const lang=langs.get(c.language_id)
            add({text:c.content.replace(/^\s*>.*$/gm,'').replace(/https?:\/\/\S+/g,''),
              time:Date.parse(c.published),author:String(creator.id),url:'https://lemmy.world/comment/'+c.id,
              language:/^(en|ar|fr|es|pt|ca|it|ro)$/.test(lang)?lang:'unknown'},post.name)
          }
        }
        for(const name of ['gunners','soccer','football@sopuli.xyz','reddevils','liverpool']){
          const data=await get(api+'post/list?community_name='+name+'&sort=New&limit=50')
          for(const {post:p,counts} of data.posts){
            if(!id(p.id)||p.deleted||p.removed||p.nsfw||!counts.comments||stat.threads>=8||
              !work.some(w=>clubs(w,p.name)===2&&Date.parse(p.published)>=w.start-86400000&&Date.parse(p.published)<end))continue
            readComments(await get(api+'comment/list?post_id='+p.id+'&sort=New&limit=50'),p.id)
            stat.threads++
          }
        }
        for(const q of queries)readComments(await get(api+'search?type_=Comments&sort=New&limit=50&q='+encodeURIComponent(q)))
      }else{
        const q='topic:'+topic+' after:'+date(start-86400000)+' before:'+date(end+86400000)
        const ids=new Set()
        for(let page=1;page<=4;page++){
          const {posts}=await get(forum+'/search.json?q='+encodeURIComponent(q)+'&page='+page)
          for(const p of posts)if(p.topic_id===topic&&id(p.id)&&Date.parse(p.created_at)>=start&&Date.parse(p.created_at)<end)ids.add(p.id)
          if(posts.length<50)break
        }
        for(let i=0;i<ids.size;i+=20){
          const params=new URLSearchParams()
          for(const n of [...ids].slice(i,i+20))params.append('post_ids[]',n)
          const data=await get(forum+'/t/'+topic+'/posts.json?'+params)
          for(const p of data.post_stream.posts){
            if(!ids.has(p.id)||p.topic_id!==topic||!id(p.user_id)||!id(p.post_number)||p.post_type!==1||
              p.version!==1||p.hidden||p.deleted_at||/\bquote\b|<aside|<blockquote/i.test(p.cooked))continue
            add({text:p.cooked.replace(/<[^>]*>/g,' ').replace(/https?:\/\/\S+/g,''),time:Date.parse(p.created_at),
              author:String(p.user_id),url:forum+'/t/'+topic+'/'+p.post_number})
          }
          stat.threads=1
        }
      }
    }catch(e){
      stat.failed++
      stat.error=/^HTTP \d{3}$/.test(e.message)?e.message:'unavailable'
    }
  }
  return stats
}
