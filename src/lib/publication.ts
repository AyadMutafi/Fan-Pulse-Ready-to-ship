import {day,deadline, provisionalBoards, type Round} from './day-one.ts'
import type {FanEdition} from './fan-xi.ts'
import {BOARD_SIZE} from './scoring.ts'
import {homeBoards} from './home-boards.ts'

type Fixture=Parameters<typeof deadline>[1][number]
// Preview and automatic display use exactly the same gate. Never mutate a lock.
export function publication(week:number,games:Fixture[],round:Round|null,edition:FanEdition|null,now:number){
  const finished=games.filter(g=>g.finished).length
  const due=round?.week===week?deadline(round,games):null
  const stop=(reason:string)=>({reason,finished,due,result:null,publish:null})
  if(games.length!==10||new Set(games.map(g=>g.id)).size!==10||games.some(g=>g.event!==week)||finished!==games.length)
    return stop('Round incomplete')
  const latestKickoff=Math.max(...games.map(g=>Date.parse(g.kickoff_time??'')))
  const early=round?.week===week && !Object.keys(round.finishes).length &&
    latestKickoff<now && now<latestKickoff+day && new Date(latestKickoff).getUTCFullYear()===2026
  if(!round||(!early&&(!due||due-day>now)))return stop('Unverified final whistle')
  if(!edition||edition.matchweek!==week)return stop('No qualifying edition')
  const result=provisionalBoards(edition,round,[],now)
  if(!result||result.pool.length<BOARD_SIZE)return stop('Fewer than five evidenced players')
  const {hyped,trusted}=homeBoards(result.pool)
  const describe=(items:typeof result.pool)=>items.map(p=>({player:p.playerName,links:p.links}))
  return {reason:'Eligible provisional board',finished,due,result,
    publish:{hyped,trusted,totw:describe(result.totw),flops:describe(result.flops)}}
}
