import type { BoardHistory } from '@/lib/board-history'
import type { HomeBoards } from '@/lib/home-boards'
import ClubLogo from '@/components/common/ClubLogo'

export function ArchiveSources({history}: {history?: BoardHistory}) {
  if (!history) return null
  return (
    <>
      {!!history.sources?.length && (
        <section className="my-3 rounded-xl border p-3 text-left text-sm">
          <h3 className="font-bold">Recovered reactions · {history.sources.length} {history.sources.length === 1 ? 'player' : 'players'}</h3>
          <p className="mb-2 text-xs text-muted-foreground">Partial coverage. Only complete boards are published.</p>
          {history.sources.map(p => (
            <details key={p.name} className="border-t py-2">
              <summary className="cursor-pointer">{p.name} · {p.urls.length} {p.urls.length === 1 ? 'post' : 'posts'}</summary>
              {p.urls.map((url,i) => <a className="inline-flex min-h-11 items-center px-2 underline" key={url}
                href={url} rel="noopener noreferrer" target="_blank">Source {i+1} ↗</a>)}
            </details>
          ))}
        </section>
      )}
      {!!history.matches.length && <MatchSources history={history} />}
    </>
  )
}

function MatchSources({history}: {history:BoardHistory}) {
  return (
    <details className="my-3 rounded-xl border bg-card p-3 text-left text-sm">
      <summary className="cursor-pointer font-semibold">Match archive · {history.matches.length} appearances</summary>
      <p className="my-2 text-xs text-muted-foreground">
        These records confirm who played. Fan rankings require verified reactions from that matchweek.
      </p>
      <ul className="max-h-64 divide-y overflow-y-auto">
        {history.matches.map(m => (
          <li key={m.name + m.url}>
            <a className="block py-2 font-semibold hover:underline" href={m.url} target="_blank" rel="noopener noreferrer">
              {m.name} ↗
              <span className="block text-xs font-normal text-muted-foreground">{m.club} v {m.opponent}</span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  )
}

export function SeasonRanks({data}: {data: HomeBoards}) {
  const season = data.season
  if (!season) return <p role="status">Season results unavailable.</p>
  return (
    <section aria-label="Season rankings" className="mt-3 text-sm">
      <p className="font-semibold">Through MW {season.through} · {season.counted.length} of {season.through} weeks counted</p>
      <p className="mt-1 text-xs text-muted-foreground">
        Only weekly Most Hyped Top 5 finishes earn points. Missing weeks are excluded.
      </p>
      {season.counted.length > 0 && <p className="my-2 text-xs">Included · {season.counted.map(w =>
        'MW ' + w + (season.live.includes(w) ? ' (provisional)' : '')).join(', ')}</p>}
      {!!season.finishes?.length && <details className="my-3 rounded-xl border px-3 text-xs">
        <summary className="cursor-pointer py-3 font-bold">{season.counted.length} ranked {season.counted.length===1?'week':'weeks'} · See contributors</summary>
        {[...season.counted].reverse().map(w=><div key={w} className="mb-3">
          <h4 className="font-semibold">MW {w}</h4>
          {season.finishes.filter(p=>p.week===w).map(p=><a key={p.playerId} href={p.url} target="_blank" rel="noopener noreferrer"
            className="flex min-h-11 items-center underline">{p.name} · {p.team} ↗</a>)}
        </div>)}
      </details>}
      {!season.leaders.length && <p className="my-4" role="status">No verified weekly finishes through MW {season.through}.</p>}
      <ol className="divide-y">
        {season.leaders.map((p,i) => (
          <li key={p.playerId}>
            <details>
              <summary className="flex min-h-16 cursor-pointer items-center gap-2 py-2">
                <span className="font-bold tabular-nums">{i+1}</span>
                <ClubLogo code={p.teamCode} size={24} />
                <span className="min-w-0 flex-1 font-bold">{p.playerName}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {p.results.length} {p.results.length === 1 ? 'finish' : 'finishes'} · {p.total.toFixed(2)} pts
                  </span>
                </span>
                {p.mood && p.results[0]?.url && <span role="img" aria-label={p.mood.label} className="text-3xl">{p.mood.emoji}</span>}
              </summary>
              {p.results.map(r => (
                <a key={r.week} href={r.url} target="_blank" rel="noopener noreferrer"
                  className="flex min-h-11 items-center justify-between gap-2 text-xs underline">
                  <span>MW {r.week} · #{r.rank}</span><span>{r.score.toFixed(2)} pts ↗</span>
                </a>
              ))}
            </details>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-muted-foreground">
        Tap a player for weekly sources. Points add unrounded weekly scores out of 100.
        Emojis show average fan mood across those finishes.
      </p>
    </section>
  )
}
