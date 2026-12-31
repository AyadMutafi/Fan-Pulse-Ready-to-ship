import {boardHistory} from '@/lib/board-history'
import {forecast} from '@/lib/density'
import {getClientIp,rateLimit} from '@/lib/rate-limit'

export async function GET(request:Request){
  if(!rateLimit('forecast:'+getClientIp(request),20,60000).ok)
    return Response.json({error:'Too many requests'},{status:429})
  const player=new URL(request.url).searchParams.get('playerId')??''
  try{
    const {season,history}=await boardHistory(0,'top')
    const result=forecast(season?.finishes??[],player,history.available[0]??0)
    return Response.json(result,{headers:{'Cache-Control':'public, s-maxage=120'}})
  }catch{
    return Response.json({error:'Weekly results unavailable'},{status:503})
  }
}
