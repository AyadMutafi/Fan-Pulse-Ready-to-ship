import { calculate } from './day-one.ts'
import { postIdentity, signalRating, type FanPost } from './fan-xi.ts'
import { BOARD_SIZE } from './scoring.ts'

type Player = {id:string; name:string; club:string}
type Shortlist = {asOf:string; competitions:{name:string;url:string;players:Player[]}[]}
export type ReviewedReaction = FanPost & {player:string; createdAt:string}

// Only the editorially verified release is passed here. Never read discovery files.
// The same player can qualify in two competitions. Ratings stop at shortlisting.
export function globalPulse(data:Shortlist, reviewed:readonly ReviewedReaction[]) {
  const roster=new Map(data.competitions.flatMap(c=>c.players.map(p=>[p.id,p] as const)))
  const end=Date.parse(data.asOf+'T00:00:00Z')
  const start=end-7*86400000
  const seen=new Set<string>()
  const leaders: (Player & {mood:NonNullable<ReturnType<typeof signalRating>>;reactions:number;score:number;urls:string[]})[]=[]
  for(const p of roster.values()){
    const authors=new Set<string>()
    const texts=new Set<string>()
    const posts=reviewed.filter(post=>{
      const time=Date.parse(post.createdAt)
      const source=postIdentity(post.url)
      const text=post.excerpt?.trim().toLowerCase().replace(/\s+/g,' ')
      if(post.player!==p.id||!source||!text||!post.authorKey?.trim()||![-1,0,1].includes(post.stance)||
        !post.createdAt?.endsWith('Z')||!(time>=start&&time<end)||seen.has(source.id)||authors.has(post.authorKey)||texts.has(text))return false
      seen.add(source.id)
      authors.add(post.authorKey)
      texts.add(text)
      return true
    })
    if(!posts.length)continue
    const count=(n:number)=>posts.filter(r=>r.stance===n).length
    const stats=calculate(count(1),count(-1),count(0))
    if(!stats)continue
    const proof=posts[0]
    const mood=signalRating({stats,playerPosts:posts.length,quote:proof.excerpt,evidenceUrl:proof.url,sentiment:stats.smoothed})
    if(mood)leaders.push({...p,mood,reactions:posts.length,score:stats.smoothed,urls:posts.map(r=>r.url)})
  }
  leaders.sort((a,b)=>b.score-a.score||b.reactions-a.reactions||a.id.localeCompare(b.id))
  return {...data,from:new Date(start).toISOString().slice(0,10),candidates:[...roster.values()].map(p=>p.name),
    covered:leaders.length,leaders:leaders.length<BOARD_SIZE?[]:leaders.slice(0,BOARD_SIZE).map(({score,...p})=>p)}
}
export type GlobalPulse = ReturnType<typeof globalPulse> & {evidence?:import('./week-status').EvidenceStats}
