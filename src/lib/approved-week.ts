import { fetchBootstrap,fetchFixtures,resolveTeamCodes } from './fpl-api'
import { live,performance } from './round-feeds'
import { redditEnabled,socialWeek } from './social-week'
import { publication } from './publication'
import { confirmed18 } from './verified-finish'
import { buildPool,deadline,day } from './day-one'

// Read-only, single-flight provisional display. The signed-off Day+1 job
// remains the sole writer. Do not infer authorization from a token alone.
async function collect(week:number) {
  const fixtures=await fetchFixtures(60000)
  const games=fixtures?.filter(g=>g.event===week)
  if(!games||games.length!==10||!games.every(g=>g.finished))return null
  const now=Date.now()
  const round=confirmed18(games,now)
  if(!round)return null
  const due=deadline(round,games)
  if(!due||now>due+day)return null
  const boot=await fetchBootstrap()
  if(!boot)return null
  const rows=await live(week)
  const codes=resolveTeamCodes(boot.teams)
  const env={...process.env,FANPULSE_X_MONTHLY_POSTS:'0',X_BEARER_TOKEN:undefined}
  const edition=await socialWeek(week,games,boot.teams,boot.elements,codes,rows,
    Math.min(now,due),env,async()=>false)
  if(!edition)return null
  const ratings=performance(edition,games,boot.elements,codes,rows)
  const input={...round,ratings}
  const {result,reason}=publication(week,games,input,edition,now)
  const eligible=result?.pool.length ?? (reason==='Fewer than five evidenced players'
    ? buildPool(edition,input,[]).length : 0)
  return {result,eligible}
}
let run:Promise<Awaited<ReturnType<typeof collect>>>|undefined
let retryAt=0
export function approvedWeek18(){
  if(process.env.FANPULSE_AUTO_MW18!=='1'||!redditEnabled(process.env))return null
  if(!run||Date.now()>=retryAt){
    retryAt=Infinity
    run=collect(18).catch(()=>null).finally(()=>{retryAt=Date.now()+300000})
  }
  return run
}
