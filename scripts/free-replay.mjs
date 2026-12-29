// Re-run the original private discovery samples offline, with no publication path.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {deadline} from '../src/lib/day-one.ts'
import {historicalElements,lineup,matcher} from './history-discovery.mjs'
import {dictionary} from './player-coverage.mjs'
import {empty,ingest,clubTag} from './free-round.mjs'
import audit from '../docs/research/history-audit.json' with {type:'json'}

export function replay(dir){
  const load=key=>JSON.parse(readFileSync(join(dir,key),'utf8'))
  const {teams,elements}=load('b')
  const fixtures=load('f')
  const code=id=>teams.find(t=>t.id===id).short_name
  return audit.map(row=>{
    const s=empty(2026,row.week)
    const games=fixtures.filter(g=>g.event===row.week)
    const cutoff=deadline(row,games)
    if(!cutoff||cutoff!==Date.parse(row.cutoff)||games.length!==10) throw Error('Incorrect archive window')
    s.timing={cutoff,finishes:row.finishes}
    s.pending=[]
    s.registered=elements.length
    const roster=historicalElements(games,elements)
    const aliases=dictionary(roster)
    const live=load('l'+row.week).elements
    const stat=s.sources.Mastodon={ok:0,failed:0,selected:true,error:'offline sample'}
    const read=(key)=>{
      const posts=load(key)
      if(!Array.isArray(posts)) throw Error('Missing archive sample '+key)
      stat.ok++
      return posts
    }
    const league=read('m'+row.week+'-PremierLeague')
    for(const game of games){
      const squad=lineup(game,roster,teams,live)
      const identify=matcher(squad,aliases)
      for(const p of squad) s.players.push({fixture:game.id,id:p.playerId,club:p.clubCode,name:p.name})
      const tag=code(game.team_h)+code(game.team_a)
      const posts=[...read('m'+row.week+'-'+tag),...league.filter(p=>p.content?.toUpperCase().includes('#'+tag))]
      for(const side of [game.team_h,game.team_a]){
        const t=clubTag(code(side))
        posts.push(...read('c'+row.week+'-'+t))
      }
      ingest(s,game.id,'Mastodon',posts,identify,Date.parse(game.kickoff_time),cutoff)
    }
    return s
  })
}

