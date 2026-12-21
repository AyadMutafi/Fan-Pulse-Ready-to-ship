import type { Snapshot } from './epl-feed.ts'
import { club } from './epl-feed.ts'
import { clubVote, type Votes } from './matchday.ts'
import { evaluatePlayer } from './player-evaluation.ts'
import { pilotWeeks, appearances } from './pilot-assessments.ts'
import { publishedEplWeeks, weeklyXI, type WeeklyAssessment, type WeeklyEdition } from './epl-weekly-editions.ts'

const simple = (s:string) => s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/ø/g,'o').replace(/[^a-z0-9]/g,'')
function compatible(name:string, full:string) {
  const parts = full.split(' ')
  return simple(name) === simple(full) ||
    (parts.length > 1 && simple(name) === simple(full[0]+parts.slice(1).join('')))
}

// Provider IDs are stable across transfers. Join the older FotMob evidence
// only on a single unambiguous player, club, date and opponent.
export function liveWeeks(snapshots:Snapshot[], votes:Votes|undefined, reviewed=publishedEplWeeks) {
  if (!snapshots.length) return pilotWeeks(votes,reviewed)
  const weeks = new Map<number,WeeklyAssessment[]>()
  const seen = new Set<string>()
  const ordered = [...snapshots].sort((a,b)=>b.kickoff-a.kickoff)
  const covered = new Set<string>()
  const linked = new Map<string,Set<number>>()
  const times = new Map<number,number>()
  for (const f of ordered) {
    const date = new Date(f.kickoff).toISOString().slice(0,10)
    const archive = appearances.filter(a=>a.date === date && a.week === f.week)
    for (const code of [f.home,f.away]) covered.add(f.week+'-'+code)
    const rows = weeks.get(f.week) ?? []
    weeks.set(f.week,rows)
    times.set(f.week, Math.max(times.get(f.week) ?? 0,f.checked))
    for (const p of f.players) {
      const id = 'api-'+p.id
      const ties = archive.filter(a=>a.clubCode===p.code && club(a.opponent)===(p.code===f.home?f.away:f.home)
        && compatible(p.name,a.name) && f.players.filter(q=>q.code===p.code && compatible(q.name,a.name)).length===1)
      const past = ties.length===1 ? ties[0] : undefined
      if (past) {
        const ids = linked.get(past.playerId) ?? new Set<number>()
        ids.add(p.id)
        linked.set(past.playerId,ids)
      }
      const manual = reviewed.find(e=>e.matchweek===f.week)?.players.find(a=>a.playerId===id && a.clubCode===p.code)
      const evidence = manual ?? past
      const team = clubVote(votes,p.code)
      const row:WeeklyAssessment = {
        playerId:id, clubCode:p.code, name:evidence?.name ?? p.name, position:p.position,
        matchRating:p.rating, teamSentiment:team ? Math.round(team.score*100) : null,
        playerPosts:evidence?.playerPosts ?? 0, sentiment:evidence?.sentiment ?? null, postsUrl:evidence?.postsUrl,
        evidenceUrl:'/epl/ratings?fixture='+f.id+'#player-'+p.id,
      }
      // One assessed week per player, even for duplicate imports or double weeks.
      const key = f.week+'-'+id
      if (!evaluatePlayer(row) || seen.has(key)) continue
      rows.push(row)
      seen.add(key)
    }
  }
  for (const week of pilotWeeks(votes,reviewed)) {
    const rows = weeks.get(week.matchweek) ?? []
    for (const p of week.players) {
      if (covered.has(week.matchweek+'-'+p.clubCode)) continue
      const ids = linked.get(p.playerId)
      const playerId = ids?.size===1 ? 'api-'+[...ids][0] : p.playerId
      if (!rows.some(r=>r.playerId===playerId)) rows.push({...p,playerId})
    }
    weeks.set(week.matchweek,rows)
    if (!times.has(week.matchweek)) times.set(week.matchweek,Date.parse(week.publishedAt))
  }
  return Array.from(weeks,([matchweek,players])=>({matchweek,players,publishedAt:new Date(times.get(matchweek)!).toISOString()}))
}

export function rankedXI(edition:WeeklyEdition,type:'totw'|'flops') {
  const rows = edition.players.filter(p=>p.playerId.startsWith('api-') && evaluatePlayer(p))
    .sort((a,b)=>(type==='totw'?1:-1)*(evaluatePlayer(b)!.units-evaluatePlayer(a)!.units) || a.playerId.localeCompare(b.playerId))
  const slots = ['GK','DF','DF','DF','DF','MF','MF','MF','FW','FW','FW']
  const chosen:WeeklyAssessment[] = []
  for (const [slot,pos] of slots.entries()) {
    const next = rows.find(p=>p.position===pos && !chosen.some(q=>q.playerId===p.playerId))
    if (!next) return []
    chosen.push({...next,xi:{type,slot}})
  }
  return weeklyXI({...edition,players:chosen},type)
}
