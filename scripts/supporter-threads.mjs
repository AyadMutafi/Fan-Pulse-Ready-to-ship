// Native public discussion discovery. Language is publisher metadata, never inferred from a tag.
export const languages=['en','fr','es','pt','it','ca','ro','ar']
export const leagueTags=['PremierLeague','EPL','PL','FediFC','Football','FootAnglais','FootballAnglais',
  'FútbolInglés','FutbolIngles','LigaInglesa','FutebolIngles','CampeonatoInglês','CalcioInglese',
  'FutbolAnglès','FotbalEnglez','الدوري_الإنجليزي','البريميرليغ']

export function discussionPool(decode,end){
  const parents=new Map(), seen=new Set()
  const stats={threads:0,replies:0,postMatch:0,byLanguage:Object.fromEntries([...languages,'other'].map(l=>[l,0]))}
  function observe(w,posts,shared=false){
    const tag=new RegExp('#\\s*'+w.tags[0]+'(?![a-z0-9_])','i')
    const matches=[]
    for(const p of posts){
      const row=decode('Mastodon',p)
      if(!row||row.time<w.start||row.time>=end)continue
      const fixture=tag.test(row.text.normalize('NFKC'))
      if(shared&&!fixture)continue
      if(/\b(?:nba|basketball|san antonio|per 100 possessions)\b/i.test(row.text))continue
      matches.push(p)
      if(!/^\d{1,24}$/.test(p.id)||!(p.replies_count>0)||p.in_reply_to_id)continue
      const tokens=new Set(row.text.toLowerCase().match(/[a-z0-9]+/g)??[])
      const club=w.clubTags.some(t=>t.length>=5&&t!=='spurs'&&tokens.has(t))
      const football=['fedifc','mastodonfc','premierleague','epl'].some(t=>tokens.has(t))
      if(!fixture&&!w.match(row.text)&&!club&&!football)continue
      const score=Math.log1p(Number(p.replies_count))+Math.log1p(Number(p.account.followers_count)||0)/3
      parents.set(p.id,{w,p,row,score})
    }
    return matches
  }
  function select(priority=()=>0){
    const result=[],perGame=new Map()
    // Reserve at most one of the three slots per fixture for priority creators.
    const ranked=[...parents.values()].sort((a,b)=>b.score-a.score)
    const first=new Map()
    for(const parent of ranked){
      const score=priority(parent)
      if(score>(first.get(parent.w.id)?.score??0))first.set(parent.w.id,{score,parent})
    }
    const preferred=new Set([...first.values()].map(x=>x.parent))
    for(const parent of [...preferred,...ranked.filter(p=>!preferred.has(p))]){
      const n=perGame.get(parent.w.id)||0
      if(n>=3)continue
      perGame.set(parent.w.id,n+1)
      result.push(parent)
    }
    return result
  }
  function accept(parent,thread){
    if(!Array.isArray(thread.descendants))throw Error('Missing replies')
    stats.threads++
    const rows=[]
    for(const reply of thread.descendants){
      if(reply.in_reply_to_id!==parent.p.id||reply.account?.acct===parent.p.account.acct)continue
      const r=decode('Mastodon',reply)
      if(!r||!(r.time>=parent.row.time&&r.time<end)||seen.has(r.url))continue
      if(!/[\p{L}\p{N}]/u.test(r.text.replace(/[@#]\s*[\p{L}\p{N}_.-]+/gu,'')))continue
      seen.add(r.url)
      const lang=String(r.language).split('-')[0].toLowerCase()
      stats.byLanguage[languages.includes(lang)?lang:'other']++
      stats.replies++
      if(r.time>=parent.w.finish)stats.postMatch++
      rows.push(reply)
      if(rows.length===40)break
    }
    return rows
  }
  return {observe,select,accept,stats}
}
