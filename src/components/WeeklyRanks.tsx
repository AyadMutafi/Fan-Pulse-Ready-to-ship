'use client'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { HomeBoards } from '@/lib/home-boards'
import ClubLogo from '@/components/common/ClubLogo'

export function useWeekRanks(week: number | null) {
  return useQuery<HomeBoards>({
    queryKey: ['home-boards', week],
    queryFn: async ({ signal }) => {
      const res = await fetch('/api/epl/boards?' + (week === null ? 'latest=1' : 'matchweek=' + week), {
        signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      })
      if (!res.ok) throw Error('Boards unavailable')
      const data = await res.json()
      if (
        (week !== null && data.matchweek !== week) ||
        !Array.isArray(data.hyped) ||
        !Array.isArray(data.trusted) ||
        !data.policy
      )
        throw Error('Invalid boards')
      return data
    },
    retry: false,
    staleTime: 60000,
    refetchInterval: 120000,
  })
}

export function WeeklyRanks({ query }: { query: ReturnType<typeof useWeekRanks> }) {
  const [mode, setMode] = useState<'hyped' | 'trusted'>('hyped')
  const data = query.data
  if (query.isError)
    return (
      <p role="alert">
        Weekly rankings unavailable.{' '}
        <button className="min-h-11 underline" onClick={() => query.refetch()}>
          Retry
        </button>
      </p>
    )
  if (!data) return <p role="status">Loading weekly rankings…</p>
  return (
    <section aria-label="Weekly rankings">
      <div role="group" aria-label="Ranking method" className="my-3 grid grid-cols-2 gap-1 text-xs font-bold">
        {(['hyped', 'trusted'] as const).map((key) => (
          <button
            key={key}
            aria-pressed={key === mode}
            onClick={() => setMode(key)}
            className="min-h-11 rounded-lg border aria-pressed:border-emerald-600 aria-pressed:bg-emerald-500/10"
          >
            {key === 'hyped' ? 'Most Hyped' : 'Most Trusted'}
          </button>
        ))}
      </div>
      <p className="mb-2 text-xs text-muted-foreground">
        {mode === 'hyped'
          ? 'Overall score · 50% fans, 30% rating, 20% evidence'
          : 'Conservative estimate of fan support'}
      </p>
      {data.awaiting || !data[mode].length ? (
        <p role="status" className="py-4 text-sm">
          Waiting for verified fan reactions{data.matchweek ? ' for MW ' + data.matchweek : ''}.
        </p>
      ) : (
        <ol className="divide-y">
          {data[mode].map((p) => (
            <li key={p.playerId} value={p.rank}>
              <a
                className="flex min-h-14 items-center gap-2 py-2 text-sm hover:underline"
                href={p.evidenceUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className="w-4 font-bold">{p.rank}</span>
                <ClubLogo code={p.teamCode} size={24} />
                <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">
                  {p.playerName}
                  <span className="block text-xs text-muted-foreground">
                    {p.teamCode} · {p.reactions} reactions{p.renormalized ? ' · No rating' : ''}
                  </span>
                </span>
                {p.mood && p.evidenceUrl && (
                  <span role="img" aria-label={p.mood.label} className="text-3xl">
                    {p.mood.emoji}
                  </span>
                )}
              </a>
            </li>
          ))}
        </ol>
      )}
      <details className="text-xs">
        <summary className="cursor-pointer py-3 font-semibold">How rankings work</summary>
        <p>{mode === 'hyped' ? data.policy.composite : data.policy.trusted}</p>
        {mode === 'hyped' && <p>{data.policy.missingRating}</p>}
        <p>Tap a player to open the source post.</p>
      </details>
    </section>
  )
}
