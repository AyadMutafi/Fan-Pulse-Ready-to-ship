import { holtForecast } from './forecast.ts'

type Item = { date:string; url:string }
export function highlights<T extends Item>(items:T[], now:number){
  const week=7*86400000
  const rows=items.filter(r=>r.url.startsWith('https://') && Date.parse(r.date)<=now)
    .sort((a,b)=>b.date.localeCompare(a.date))
  const fresh=rows.filter(r=>now-Date.parse(r.date)<week)
  const pool=fresh.length?fresh:rows
  const index=pool.length ? Math.floor(now/week)*3%pool.length : 0
  return {archived:!fresh.length,threads:pool.slice(index).concat(pool.slice(0,index)).slice(0,3)}
}

type Finish = {week:number;playerId:string;name:string;team:string;url:string;score:number}
export function forecast(rows:Finish[], playerId:string, through:number){
  const history=rows.filter(r=>r.playerId===playerId && r.url.startsWith('https://') &&
    Number.isFinite(r.score)&&r.week<=through).sort((a,b)=>b.week-a.week)
  const points:Finish[]=[]
  for(const r of history){
    if(r.week!==through-points.length)break
    points.unshift(r)
  }
  if(points.length<3)return {status:'insufficient-data',forecast:null,
    message:'Choose a player with three consecutive ranked finishes through the latest ranked week.'}
  const fit=holtForecast(points.map(r=>r.score),1)!
  return {status:'estimate',metric:'Weekly Most Hyped composite',week:through+1,
    forecast:Math.max(0,Math.min(100,fit.forecast[0])),history:points}
}

const tokens=(s:string)=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
export function searchReviewed<T extends {text:string;url:string}>(items:T[],query:string){
  const terms=tokens(query.slice(0,120))
  if(!terms.length)return []
  return items.filter(item=>{
    const words=tokens(item.text)
    return item.url.startsWith('https://') && terms.every(term=>words.some(word=>word.startsWith(term)))
  }).slice(0,20)
}
