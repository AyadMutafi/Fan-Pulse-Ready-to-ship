import { liveWeeks } from '@/lib/epl-live'
import { ratingsSummary } from '@/lib/epl-rating-store'
import { evaluatePlayer, ratingLevel } from '@/lib/player-evaluation'

export const dynamic = 'force-dynamic'
export default async function Ratings({searchParams}:{searchParams:Promise<{fixture?:string}>}) {
  const {fixture} = await searchParams
  const data = await ratingsSummary().catch(()=>null)
  const matches = data?.fixtures.sort((a,b)=>b.kickoff-a.kickoff) ?? []
  const match = matches.find(f=>String(f.id)===fixture)
  const edition = match && data ? liveWeeks([match],{votes:data.votes,myVotes:[]}).find(w=>w.matchweek===match.week) : undefined
  return <main className="mx-auto max-w-3xl space-y-4 p-5">
    <a href={fixture?'/epl/ratings':'/#home'} className="underline">{fixture?'All matches':'FanPulse'}</a>
    <h1 className="text-2xl font-bold">Premier League · 2026/27</h1>
    <p>Match ratings from <a href="https://www.api-football.com/" className="underline">API-Football</a>. The emoji shows the weighted FanPulse rating. Unused substitutes are excluded.</p>
    {!matches.length && <p>Match feed unavailable. <a className="underline" href="/epl/standings/evidence">Open the FotMob archive</a></p>}
    {match ? <>
      <h2 className="font-bold">MW {match.week} · {match.home} v {match.away}</h2>
      <p className="text-sm">Fixture {match.id} · Checked {new Date(match.checked).toISOString().slice(0,16).replace('T',' ')} UTC</p>
      <table className="w-full text-left text-sm">
        <thead><tr><th>Player</th><th>Min</th><th>Source</th><th>Pulse</th></tr></thead>
        <tbody>{match.players.map(p=>{
          const row=edition?.players.find(r=>r.evidenceUrl==='/epl/ratings?fixture='+match.id+'#player-'+p.id)
          const score=row && evaluatePlayer(row)
          const mood=score && ratingLevel(score.units/1000)
          return <tr key={p.id} id={'player-'+p.id} className="border-t target:bg-muted">
            <th className="py-3">{p.name}<span className="block text-xs font-normal">{p.code} · {p.position}</span></th>
            <td>{p.minutes}</td><td>{p.rating===null?'Pending':'Rated'}</td>
            <td>{mood?<span className="text-2xl" role="img" aria-label={mood.label}>{mood.emoji}</span>:'Unrated'}</td>
          </tr>
        })}</tbody>
      </table>
    </> : matches.map(f=><a className="block rounded-xl border p-4" key={f.id} href={'/epl/ratings?fixture='+f.id}>
      <strong>MW {f.week} · {f.home} v {f.away}</strong>
      <span className="block text-sm">{new Date(f.kickoff).toISOString().slice(0,10)} · {f.players.filter(p=>p.rating!==null).length}/{f.players.length} rated</span>
    </a>)}
  </main>
}
