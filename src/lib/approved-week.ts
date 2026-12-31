import { fetchBootstrap,fetchFixtures,resolveTeamCodes } from './fpl-api'
import { live,performance } from './round-feeds'
import { redditEnabled,socialWeek } from './social-week'
import { publication } from './publication'
import { storedRound } from './week-lock'
import { deadline,day } from './day-one'

// Read-only, single-flight provisional display. The signed-off Day+1 job
// remains the sole writer. Do not infer authorization from a token alone.
async function collect(week:number) {
  const fixtures=await fetchFixtures(60000)
  const games=fixtures?.filter(g=>g.event===week)
  if(!games||games.length!==10||!games.every(g=>g.finished))return null
  const now=Date.now()
  const round=await storedRound(week)
  const due=round&&deadline(round,games)
  // Before Day+1 a finished round may lack stored timing. The earliest
  // possible cutoff is 24h after the last kick-off. Never extrapolate FT.
  const earliest=Math.max(...games.map(g=>Date.parse(g.kickoff_time)))+day
  if(!due&&!(now<earliest))return null
  if(due&&now>due+day)return null
  const boot=await fetchBootstrap()
  if(!boot)return null
  const rows=await live(week)
  const codes=resolveTeamCodes(boot.teams)
  const env={...process.env,FANPULSE_X_MONTHLY_POSTS:'0',X_BEARER_TOKEN:undefined}
  const edition=await socialWeek(week,games,boot.teams,boot.elements,codes,rows,
    Math.min(now,due??earliest),env,async()=>false)
  if(!edition)return null
  const ratings=performance(edition,games,boot.elements,codes,rows)
  return publication(week,games,{week,finishes:round?.finishes??{},ratings},edition,now).result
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
