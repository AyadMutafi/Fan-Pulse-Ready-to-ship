'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fanMood } from '@/lib/fan-mood'
import ClubLogo from '@/components/common/ClubLogo'

interface Player {
  fplId: number
  webName: string
  teamCode: string
  position: string
  price: number
  form: number
  ownershipPct: number
  totalPoints: number
  syncedAt: string
}

interface Candidate extends Pick<Player, 'webName' | 'teamCode' | 'fplId' | 'ownershipPct'> {
  voteCount: number
  fanSentiment: number
  captainPulseScore?: number
  differentialScore?: number
}

function useFplRows<T>(endpoint: string, field: 'players' | 'candidates') {
  return useQuery<T[]>({
    queryKey: ['fantasy', endpoint],
    queryFn: async ({ signal }) => {
      const res = await fetch(`/api/fpl/${endpoint}`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      })
      if (!res.ok) throw new Error('Unavailable')
      const json = await res.json()
      if (json.error || !Array.isArray(json[field])) throw new Error('Missing results')
      return json[field]
    },
  })
}

function Community({ captain = false }: { captain?: boolean }) {
  const query = useFplRows<Candidate>(
    captain ? 'captain-pulse?limit=10' : 'differentials?limit=10',
    'candidates',
  )
  // Older, cached responses contained proxy scores without a sample count.
  const rows =
    query.data?.filter(
      (c) =>
        c.voteCount > 0 &&
        fanMood(c.fanSentiment) !== null &&
        Number.isFinite(captain ? c.captainPulseScore : c.differentialScore),
    ) ?? []
  return (
    <section className="rounded-2xl border bg-card p-5">
      <h3 className="font-bold text-lg">{captain ? 'Captain shortlist' : 'Club mood and ownership'}</h3>
      <p className="my-2 text-sm text-muted-foreground">
        {captain
          ? 'Fan Pulse combines form (35%), club votes (30%), season points (20%) and ownership (15%).'
          : 'Compare the average club vote with the share of FPL teams picking each player. These measure different things.'}
      </p>
      {query.isError ? (
        <button className="underline text-sm" onClick={() => query.refetch()}>
          Unavailable · Retry
        </button>
      ) : !rows.length ? (
        <p className="text-sm">{query.isPending ? 'Checking votes…' : 'Awaiting enough fan reactions'}</p>
      ) : (
        <ol className="divide-y">
          {rows.map((c) => (
            <li key={c.fplId} className="py-3 text-sm">
              <div className="flex justify-between gap-3 font-semibold">
                <span>
                  {c.webName} · {c.teamCode}
                </span>
                <span>{captain ? `Composite ${c.captainPulseScore}/100` : `${c.ownershipPct}% owned`}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {fanMood(c.fanSentiment)?.emoji} All saved club votes · {Math.round(c.fanSentiment)}/100 · {c.voteCount}{' '}
                {c.voteCount === 1 ? 'vote' : 'votes'}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

export default function FPLTab() {
  const [position, setPosition] = useState('')
  const query = useFplRows<Player>(`players?limit=10&position=${position}`, 'players')
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Fantasy Premier League</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Most selected players by FPL ownership. Choose a position to compare up to ten players.
        </p>
      </div>
      <div className="flex gap-1.5 flex-wrap" role="group" aria-label="Position">
        {['', 'GK', 'DEF', 'MID', 'FWD'].map((pos) => (
          <button
            key={pos}
            aria-pressed={pos === position}
            onClick={() => setPosition(pos)}
            className="px-3 py-2 font-semibold text-sm rounded-full border aria-pressed:bg-emerald-800 aria-pressed:text-white"
          >
            {pos || 'All'}
          </button>
        ))}
      </div>
      {query.isError ? (
        <button className="underline" onClick={() => query.refetch()}>
          FPL data unavailable · Retry
        </button>
      ) : !query.data?.length ? (
        <p role="status">{query.isPending ? 'Checking FPL data…' : 'Awaiting FPL player data'}</p>
      ) : (
        <div className="rounded-2xl bg-card border p-3 sm:p-5">
          <table className="w-full text-xs sm:text-sm text-right tabular-nums">
            <thead>
              <tr className="text-muted-foreground">
                <th className="text-left">Player</th>
                <th>Form</th>
                <th>Points</th>
                <th>Owned</th>
              </tr>
            </thead>
            <tbody>
              {query.data.map((p) => (
                <tr key={p.fplId} className="border-t">
                  <th scope="row" className="text-left py-3">
                    <div className="flex gap-2 items-center">
                      <span className="hidden sm:block">
                        <ClubLogo code={p.teamCode} size={26} />
                      </span>
                      <div>
                        <div className="break-words">{p.webName}</div>
                        <div className="text-muted-foreground font-normal">
                          {p.teamCode} · {p.position} {p.price > 0 && `· £${p.price.toFixed(1)}m`}
                        </div>
                        {Number.isFinite(Date.parse(p.syncedAt)) && (
                          <time
                            className="text-[11px] text-muted-foreground font-normal"
                            dateTime={p.syncedAt}
                          >
                            Synced {new Date(p.syncedAt).toLocaleDateString('en-GB')}
                          </time>
                        )}
                      </div>
                    </div>
                  </th>
                  <td>{p.form ?? '—'}</td>
                  <td>{p.totalPoints ?? '—'}</td>
                  <td>{Number.isFinite(p.ownershipPct) ? `${p.ownershipPct}%` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h2 className="font-bold text-xl">Community view</h2>
      <p className="text-sm text-muted-foreground">
        Votes reflect how people feel about a club. They don’t rate individual players or predict points.
      </p>
      <div className="grid gap-4 md:grid-cols-2 items-start">
        <Community captain />
        <Community />
      </div>
      <a className="inline-block underline text-sm" href="https://fantasy.premierleague.com/">
        Open Fantasy Premier League
      </a>
    </div>
  )
}
