// Public Bluesky generator feeds are discovery only. An appearance, feed name,
// player mention or local sentiment prediction never constitutes a verified vote.
import feeds from './epl-feeds.json' with {type:'json'}

export async function scanFeeds(work,end,load,now,decode,accept,deep=false) {
  const stat={selected:true,ok:0,failed:0,received:0,extraPages:0,byClub:{},skipped:0}
  const jobs=[]
  const seen=new Set()
  for(const w of work) for(const club of w.codes){
    const list=feeds[club]??[]
    if(!list.length){stat.skipped++;continue}
    for(const uri of list)jobs.push({w,club,uri,prior:new Set(),page:0,cursor:''})
  }
  // Breadth first. Recurring scans read just one page per feed. A manual
  // matchweek replay may walk older pages up to the fixed cap.
  while(jobs.length){
    const {w,club,uri,prior,page,cursor}=jobs.shift()
    const url='https://public.api.bsky.app/xrpc/app.bsky.feed.getFeed?feed='+encodeURIComponent(uri)+
      '&limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):'')
    try{
      const data=await load(url)
      if(!Array.isArray(data.feed))throw Error('Bad feed')
      stat.ok++
      stat.lastSuccess=now
      if(page)stat.extraPages++
      const rows=[]
      let recent=false
      for(const item of data.feed){
        if(item?.reason)continue
        const p=item?.post
        const row=decode('Bluesky',p)
        if(!row||!(row.time>=w.start))continue
        recent=true
        if(row.time>=end||seen.has(w.id+'|'+row.url))continue
        seen.add(w.id+'|'+row.url)
        if(!w.match(row.text)&&!w.multi?.(row.text)?.length)continue
        rows.push(p)
      }
      stat.byClub[club]=(stat.byClub[club]??0)+rows.length
      stat.received+=rows.length
      accept(w,rows)
      const next=data.cursor
      if(deep&&page<23&&recent&&typeof next==='string'&&next.length&&next.length<=2048&&!prior.has(next)){
        prior.add(next)
        jobs.push({w,club,uri,prior,page:page+1,cursor:next})
      }
    }catch(e){
      stat.failed++
      stat.error=/^HTTP \d{3}$/.test(e.message)?e.message:'unavailable'
      if(/^HTTP (401|403|429)$/.test(stat.error))break
    }
  }
  return stat
}

// Keep templated event updates out of the sentiment queue. This negative
// filter cannot establish that every remaining author is a supporter.
export function eventUpdate(text){
  return /(?:🔄|↔|\bsubstitution\b|\bbonus (?:pts|points)\b|\bstarting (?:xi|11)\b|\bteam news\b|\bline[ -]?ups?\b|\bminute['’]?s? played\b|\bxG[: ]|\bMATCH EVENT\b|\bDID IT BANG\b)/iu.test(text)
}

export function sampleCoverage(state){
  const ids=new Set(state.players.map(p=>p.id))
  const distinct=rows=>new Set(rows.filter(r=>ids.has(r.player)).map(r=>r.player)).size
  const single=distinct(state.items)
  const mentions=[...state.items,...(state.discussions??[]).flatMap(d=>d.ids.map(player=>({player})))]
  const matched=distinct(mentions)
  const all=distinct([...mentions,...(state.events??[]).flatMap(d=>d.ids.map(player=>({player})))])
  const target=Math.ceil(ids.size*0.8)
  return {participants:ids.size,single,all,matched,target,shortfall:Math.max(0,target-matched),
    suggested:distinct(state.items.filter(r=>['positive','negative','neutral','mixed'].includes(r.suggestion))),
    completeRoster:!!ids.size&&!!state.timing?.cutoff&&state.pending?.length===0}
}

// One review link per multi-player discussion. Never infer an individual
// stance from a sentence about teammates or credit the post as multiple votes.
export function multiMatcher(squad,aliases,normalize) {
  const owners=new Map()
  for(const p of squad)for(const a of aliases[p.playerId]??[]){
    if(a.length<3)continue
    const ids=owners.get(a)??new Set()
    ids.add(p.playerId)
    owners.set(a,ids)
  }
  return text=>{
    const s=' '+normalize(text.replace(/https?:\/\/\S+|@[\p{L}\p{N}._-]+/gu,' '))+' '
    const ids=new Set()
    for(const [a,people] of owners){
      if(!s.includes(' '+a+' '))continue
      if(people.size!==1)return []
      ids.add(people.values().next().value)
    }
    return ids.size>=2&&ids.size<=4?[...ids]:[]
  }
}

// A language hint can route untagged comments through local review. A forum's
// country never supplies a label. Keep the source language 'unknown' and require
// both a unique cue language and independent positive/negative model agreement.
export function reviewLanguage(text){
  const hints={
    en:'was|were|has been|he is|what a|that was|this is|played|his|today|tonight|for us',
    fr:'était|a été|quel|quelle|avec|son match|ce soir|aujourd’hui',
    es:'jugó|ha sido|estuvo|esta noche|qué|hoy|jugador',
    pt:'jogou|estava|hoje|foi|jogador|que defesa',
    it:'giocato|oggi|partita|giocatore|stasera|è stato',
    ca:'avui|partit|jugadoràs|ha jugat|quina',
    ro:'astăzi|azi|meci|a fost|jucător|jucat',
    ar:'كان|اليوم|مباراة|لعب|لاعب|هدف|تصدي|تمريرة'
  }
  const body=text.normalize('NFC').toLowerCase().replace(/https?:\/\/\S+|[@#][\p{L}\p{N}_]+/gu,' ')
  const matches=Object.entries(hints).filter(([,s])=>new RegExp('(?:^|[^\\p{L}])(?:'+s+')(?![\\p{L}])','u').test(body))
  return matches.length===1?matches[0][0]:'unknown'
}
export async function localSuggestion(text,language,infer,reviewPost){
  if(language!=='unknown')return reviewPost(text,language,infer)
  const hint=reviewLanguage(text)
  if(hint==='unknown')return {suggestion:'review',reason:'missing language'}
  const result=await reviewPost(text,hint,infer)
  return result.reason==='agreement'?{...result,reason:'agreement · inferred '+hint}:{suggestion:'review',reason:'unconfirmed language'}
}

// On an explicit backfill, look for other in-window replies in the same club
// conversations. A profile is never presumed to be a supporter or an authority.
export async function supporterReplies(work,state,end,load,decode,accept){
  const stats={selected:true,ok:0,failed:0,received:0}
  const used=new Set()
  const players=new Map(state.players.map(p=>[p.id,p]))
  const jobs=[]
  for(const w of work)for(const club of w.codes){
    const counts=new Map()
    for(const i of state.items){
      if(i.fixture!==w.id||i.platform!=='Bluesky'||players.get(i.player)?.club!==club)continue
      const id=/^https:\/\/bsky\.app\/profile\/(did:plc:[a-z2-7]{24})\/post\/[a-z0-9]+$/.exec(i.url)?.[1]
      if(!id||used.has(id))continue
      counts.set(id,(counts.get(id)??0)+1)
    }
    for(const [id] of [...counts].sort((a,b)=>b[1]-a[1]).slice(0,4)){
      used.add(id)
      jobs.push({id,w})
    }
  }
  const known=new Set(state.items.map(x=>x.url))
  for(const {id,w} of jobs.slice(0,80)){
    try{
      const data=await load('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor='+encodeURIComponent(id)+'&limit=100&filter=posts_with_replies')
      if(!Array.isArray(data?.feed))throw Error('Unexpected response')
      stats.ok++
      for(const {post,reason} of data.feed){
        if(reason||post?.author?.did!==id||post.author.labels?.length)continue
        const row=decode('Bluesky',post)
        if(!row||known.has(row.url)||!(row.time>=w.start&&row.time<end)||eventUpdate(row.text))continue
        const player=w.match(row.text)
        if(!player||work.some(g=>g!==w&&g.match(row.text)))continue
        const normalized=row.text.toLowerCase().replace(/[\s.-]/g,'')
        const context=w.clubTags.some(tag=>normalized.includes(tag))||/\b(goal|assist|save|tackle|match|penalty|defend|midfield|keeper|football|cross|shot|ball|finish|motm)\b/iu.test(row.text)
        if(!context&&!(row.time<=w.start+3*3600000&&post.record.reply))continue
        known.add(row.url)
        stats.received++
        accept(w,[post])
      }
    }catch(e){
      stats.failed++
      stats.error=/^HTTP \d{3}$/.test(e.message)?e.message:'unavailable'
      if(/^HTTP (401|403|429)$/.test(stats.error)||stats.failed>=3)break
    }
  }
  return stats
}
