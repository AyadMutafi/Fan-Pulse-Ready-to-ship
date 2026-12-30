// Aggregate-only discovery. No author, comment, key or chat body in the checkpoint.
import inventory from './football-accounts.json' with {type:'json'}
import {eventUpdate,reviewLanguage} from './epl-feeds.mjs'
import {suggest} from './football-review.mjs'

export function videosFor(work,end){
  const videos=new Map()
  for(const a of inventory){
    const id=a.profiles.YouTube?.source.match(/^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/)?.[1]
    const w=work.find(x=>x.id===a.watchalong?.fixture)
    const time=Date.parse(a.watchalong?.start)
    if(id&&w&&time<end&&Math.abs(time-w.start)<3*3600000)videos.set(id,w)
  }
  return videos
}
async function api(path,params,key,token){
  const r=await fetch('https://www.googleapis.com/youtube/v3/'+path+'?'+new URLSearchParams(params),
    {redirect:'error',headers:token?{Authorization:'Bearer '+token}:{'X-Goog-Api-Key':key},signal:AbortSignal.timeout(10000)})
  if(!r.ok)throw Error('HTTP '+r.status)
  return r.json()
}

export async function watchalongs(work,end,key,load=api,token){
  const videos=videosFor(work,end)
  const stat={selected:!!key&&!!videos.size,videos:videos.size,ok:0,failed:0,received:0,replies:0,chat:0,mentions:0,suggestions:0}
  if(!stat.selected)return {...stat,error:videos.size?'API key unavailable':'No matching stream'}
  const ids=[...videos.keys()]
  const seen=new Set(),authors=new Set()
  function inspect(id,author,text,published,w,kind){
    const t=Date.parse(published)
    if(!id||!author||!text||typeof text!=='string'||seen.has(id)||!(t>=w.start&&t<end))return
    seen.add(id)
    stat.received++
    if(kind)stat[kind]++
    const player=w.match(text)
    if(!player||eventUpdate(text)||authors.has(author+'/'+player))return
    authors.add(author+'/'+player)
    stat.mentions++
    if(['positive','negative'].includes(suggest(text,reviewLanguage(text))))stat.suggestions++
  }
  async function get(path,params){
    const data=await load(path,params,key,path==='liveChat/messages'?token:undefined)
    if(!Array.isArray(data?.items))throw Error('Missing data')
    stat.ok++
    return data.items
  }
  // Rotate up to four videos per 15-minute poll. Never buy quota or retry denials.
  const batch=Array.from({length:Math.min(4,ids.length)},(_,i)=>ids[(Math.floor(end/900000)*4+i)%ids.length])
  let details
  try{details=await get('videos',{part:'snippet,liveStreamingDetails',id:batch.join(',')})}
  catch{return {...stat,failed:1,error:'Video lookup unavailable'}}
  for(const v of details){
    const w=videos.get(v.id),owner=v.snippet?.channelId,stream=v.liveStreamingDetails
    if(!batch.includes(v.id)||!owner||!w||!(Math.abs(Date.parse(stream?.actualStartTime)-w.start)<10800000))continue
    try{
      if(stream.activeLiveChatId&&!stream.actualEndTime){
        if(!token){stat.error="Chat authorization unavailable";continue}
        const chat=await get('liveChat/messages',{part:'snippet',liveChatId:stream.activeLiveChatId,maxResults:200})
        for(const m of chat){
          const s=m.snippet
          if(s?.liveChatId===stream.activeLiveChatId&&s.type==='textMessageEvent'&&s.authorChannelId!==owner)
            inspect(m.id,s.authorChannelId,s.textMessageDetails?.messageText,s.publishedAt,w,'chat')
        }
      }else{
        const threads=await get('commentThreads',{part:'snippet,replies',videoId:v.id,order:'time',textFormat:'plainText',maxResults:100})
        for(const thread of threads){
          const top=thread.snippet?.topLevelComment
          if(!top?.id||top.snippet?.videoId!==v.id)continue
          for(const m of [top,...thread.replies?.comments??[]]){
            const s=m.snippet,author=s?.authorChannelId?.value
            if(!s||s.videoId!==v.id||author===owner||s.updatedAt!==s.publishedAt)continue
            if(m!==top&&(s.parentId!==top.id||author===top.snippet.authorChannelId?.value||Date.parse(s.publishedAt)<Date.parse(top.snippet.publishedAt)))continue
            inspect(m.id,author,s.textDisplay,s.publishedAt,w,m===top?null:'replies')
          }
        }
      }
    }catch(e){
      stat.failed++
      stat.error='Discussion unavailable'
      if(/^HTTP (401|403|429)$/.test(e.message))break
    }
  }
  return stat
}
