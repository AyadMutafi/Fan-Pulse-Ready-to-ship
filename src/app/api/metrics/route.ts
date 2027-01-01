import {configured,siteId,visitorEvent} from '@/lib/visitor-events'
import {rateLimit,getClientIp} from '@/lib/rate-limit'
import {getSiteUrl} from '@/lib/site-url'

// Server-to-server only. Discard response IDs and never forward client headers.
export async function POST(req:Request) {
  const empty=()=>new Response(null,{status:204})
  if (!configured(siteId) || req.headers.get('sec-fetch-site')!=='same-origin' ||
      req.headers.get('dnt')==='1') return empty()
  const event=visitorEvent(req.headers.get('x-fanpulse-event')??'',req.headers.get('x-fanpulse-category')??'')
  if (!event || !rateLimit('metrics:'+getClientIp(req),40,60000).ok) return empty()
  try {
    const response=await fetch('https://gateway.umami.is/api/send',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(3000),
      headers:{'Content-Type':'application/json','User-Agent':'Mozilla/5.0 (Server)'},
      body:JSON.stringify({type:'event',payload:{
        website:siteId,hostname:new URL(getSiteUrl()).hostname,...event,
      }}),
    })
    if (!response.ok) console.warn('Analytics delivery failed',response.status)
  } catch { console.warn('Analytics unavailable') }
  return empty()
}
