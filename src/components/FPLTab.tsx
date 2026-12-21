'use client'

import { useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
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
        Number.isSafeInteger(c.voteCount) && c.voteCount > 0 &&
        (captain || (Number.isFinite(c.ownershipPct) && c.ownershipPct >= 0 && c.ownershipPct <= 100)) &&
        fanMood(c.fanSentiment) !== null &&
        Number.isFinite(captain ? c.captainPulseScore : c.differentialScore),
    ) ?? []
  if (!query.isPending && !query.isError && !rows.length) return null
  return (
    <section className="rounded-2xl border bg-card p-5">
      <h3 className="font-bold text-lg">{captain ? 'Captain shortlist' : 'Club mood and ownership'}</h3>
      <p className="my-2 text-sm text-muted-foreground">
        {captain
          ? 'Fan Pulse combines form (35%), club votes (30%), season points (20%) and ownership (15%).'
          : 'Compare the average club vote with the share of FPL teams picking each player. These measure different things.'}
      </p>
      {query.isError ? (
        <button className="underline min-h-11 text-sm" onClick={() => query.refetch()}>
          Unavailable · Retry
        </button>
      ) : !rows.length ? (
        <p className="text-sm">Checking votes…</p>
      ) : (
        <ol className="mt-4 grid gap-3">
          {rows.map((c, index) => {
            const mood = fanMood(c.fanSentiment)
            return (
              <li key={c.fplId} className="rounded-xl border bg-background p-3 text-sm">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold tabular-nums text-muted-foreground">#{index + 1}</span>
                  <ClubLogo code={c.teamCode} size={32} />
                  <div className="min-w-0 flex-1">
                    <h4 className="break-words font-bold">{c.webName}</h4>
                    <span className="text-xs text-muted-foreground">{c.teamCode}</span>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-bold tabular-nums">{captain ? `${c.captainPulseScore}/100` : `${c.ownershipPct}%`}</p>
                    <p className="text-xs text-muted-foreground">{captain ? 'Composite' : 'Owned'}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-2 border-t pt-2 text-xs">
                  <span role="img" aria-label={mood?.label} className="text-lg">{mood?.emoji}</span>
                  <span>Club mood · {Math.round(c.fanSentiment)}/100</span>
                  <span className="ml-auto text-muted-foreground">{c.voteCount} saved {c.voteCount === 1 ? 'vote' : 'votes'}</span>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

const columns = [
  { field: 'form', label: 'Form' },
  { field: 'totalPoints', label: 'Points' },
  { field: 'ownershipPct', label: 'Owned' },
] as const
type Field = (typeof columns)[number]['field']

function syncDate(iso: string) {
  return Number.isFinite(Date.parse(iso))
    ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : null
}

export default function FPLTab() {
  const [sort, setSort] = useState<{ field: Field; descending: boolean }>({
    field: 'ownershipPct',
    descending: true,
  })
  const [position, setPosition] = useState('')
  const query = useFplRows<Player>(`players?limit=10&position=${position}`, 'players')
  const rows = [...(query.data ?? [])].sort((a, b) => {
    const x = a[sort.field],
      y = b[sort.field]
    if (!Number.isFinite(x) || !Number.isFinite(y))
      return Number(Number.isFinite(y)) - Number(Number.isFinite(x))
    return sort.descending ? y - x : x - y
  })
  const dates = new Set(rows.map((p) => syncDate(p.syncedAt)))
  const commonDate = dates.size === 1 && rows.length ? syncDate(rows[0].syncedAt) : null
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Fantasy Premier League</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Compare up to ten of the most selected players. Tap a column to sort this list.
        </p>
      </div>
      <div
        className="grid grid-cols-5 gap-1 p-1 rounded-2xl border bg-card sm:max-w-md"
        role="group"
        aria-label="Position"
      >
        {['', 'GK', 'DEF', 'MID', 'FWD'].map((pos) => (
          <button
            key={pos}
            aria-pressed={pos === position}
            onClick={() => setPosition(pos)}
            className="min-h-11 text-sm font-semibold rounded-xl hover:bg-muted aria-pressed:bg-emerald-800 aria-pressed:text-white dark:aria-pressed:bg-emerald-300 dark:aria-pressed:text-emerald-950"
          >
            {pos || 'All'}
          </button>
        ))}
      </div>
      {query.isError ? (
        <button className="underline min-h-11" onClick={() => query.refetch()}>
          FPL data unavailable · Retry
        </button>
      ) : !query.data?.length ? (
        <div role="status">
          {query.isPending ? (
            <>
              <span className="sr-only">Checking FPL data…</span>
              <div aria-hidden className="bg-card px-3 rounded-2xl divide-y border">
                {Array.from({ length: 10 }, (_, index) => (
                  <div key={index} className="flex justify-between gap-4 py-5">
                    <span className="bg-accent rounded h-5 w-1/3" />
                    <span className="bg-accent rounded h-5 w-1/4" />
                  </div>
                ))}
              </div>
            </>
          ) : (
            'Awaiting FPL player data'
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-card border px-2 sm:px-5 overflow-x-auto">
          <table className="w-full text-sm text-right tabular-nums">
            <caption className="text-left text-xs py-3 border-b text-muted-foreground">
              {commonDate ? `Synced ${commonDate}` : 'Most selected players'} · FPL ownership
            </caption>
            <thead>
              <tr className="text-muted-foreground">
                <th scope="col" className="text-left text-xs">
                  Player
                </th>
                {columns.map(({ field, label }) => (
                  <th
                    key={field}
                    scope="col"
                    aria-sort={
                      sort.field === field ? (sort.descending ? 'descending' : 'ascending') : undefined
                    }
                  >
                    <button
                      className="inline-flex pl-1 min-h-11 min-w-11 items-center justify-end gap-0.5 text-xs hover:underline"
                      onClick={() => setSort({ field, descending: field !== sort.field || !sort.descending })}
                    >
                      {label}
                      {sort.field === field &&
                        (sort.descending ? (
                          <ArrowDown aria-hidden className="size-3" />
                        ) : (
                          <ArrowUp aria-hidden className="size-3" />
                        ))}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.fplId} className="border-t">
                  <th scope="row" className="text-left py-3">
                    <div className="flex gap-2 items-center">
                      <span
                        className="hidden min-[375px]:grid place-items-center size-8 shrink-0 rounded-full dark:bg-white"
                        aria-hidden
                      >
                        <ClubLogo code={p.teamCode} size={26} />
                      </span>
                      <div>
                        <div className="[overflow-wrap:anywhere]">{p.webName}</div>
                        <div className="text-xs text-muted-foreground font-normal">
                          {p.teamCode} · {p.position} {p.price > 0 && `· £${p.price.toFixed(1)}m`}
                        </div>
                        {!commonDate && syncDate(p.syncedAt) && (
                          <time
                            className="text-[11px] text-muted-foreground font-normal"
                            dateTime={p.syncedAt}
                          >
                            Synced {syncDate(p.syncedAt)}
                          </time>
                        )}
                      </div>
                    </div>
                  </th>
                  {columns.map(({ field }) => (
                    <td
                      key={field}
                      className={
                        field === sort.field ? 'font-bold text-emerald-800 dark:text-emerald-300' : ''
                      }
                    >
                      {Number.isFinite(p[field]) ? `${p[field]}${field === 'ownershipPct' ? '%' : ''}` : '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h2 className="font-bold text-xl">Community view</h2>
      <p className="text-sm text-muted-foreground">
        Club votes help build the community shortlists. They don’t rate players or predict points. <a className="inline-flex min-h-11 items-center font-semibold underline" href="#club-vote">Vote for your club on Matchday</a>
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
