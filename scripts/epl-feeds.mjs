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
      if(deep&&page<11&&recent&&typeof next==='string'&&next.length&&next.length<=2048&&!prior.has(next)){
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
    suggested:distinct(state.items.filter(r=>['positive','negative','neutral'].includes(r.suggestion))),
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
