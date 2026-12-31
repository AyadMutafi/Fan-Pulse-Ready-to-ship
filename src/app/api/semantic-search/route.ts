import {searchReviewed} from '@/lib/density'
import {reviewedDiscussions} from '@/lib/epl-discussions'
import {recentReports} from '@/lib/transfer-pulse/reviewed-reports'
import {publishedFanWeeks} from '@/lib/published-fan-weeks'
import {postIdentity} from '@/lib/fan-xi'
import {getClientIp,rateLimit} from '@/lib/rate-limit'

export function GET(request:Request){
  if(!rateLimit('search:'+getClientIp(request),30,60000).ok)
    return Response.json({error:'Too many requests'},{status:429})
  const params=new URL(request.url).searchParams
  const query=params.get('q')??params.get('query')??''
  const rows=[
    ...recentReports('all',Date.now()).map(r=>({text:r.title+' '+r.summary,url:r.url})),
    ...reviewedDiscussions().map(r=>({text:r.home+' '+r.away+' '+r.summary,url:r.url})),
    ...publishedFanWeeks.flatMap(w=>w.players.flatMap(p=>p.posts.flatMap(post=>
      post.excerpt && postIdentity(post.url)?[{text:p.name+' '+p.clubCode+' '+post.excerpt,url:post.url}]:[])))
  ]
  return Response.json({mode:'reviewed keyword search',results:searchReviewed(rows,query)},
    {headers:{'Cache-Control':'public, s-maxage=300'}})
}
