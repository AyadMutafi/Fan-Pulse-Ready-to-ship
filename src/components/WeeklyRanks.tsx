'use client'
import { WeekEvidence } from './EvidencePanel'
import { LiveCount } from './LiveNumbers'
import { topFiveGap, explanations, weekState } from '@/lib/week-status'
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
  if (!data) return (
    <div role="status" className="min-h-[51rem] space-y-3 pt-3 lg:min-h-0 lg:pt-0">
      <p>Loading weekly rankings…</p>
      <div aria-hidden="true" className="h-40 rounded-xl bg-muted lg:hidden"/>
      {[0,1,2,3,4].map(i=><div key={i} aria-hidden="true" className="h-20 rounded-xl bg-muted lg:hidden"/>)}
    </div>
  )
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
      {!data.awaiting && data[mode].length > 0 && (
        <p className="mb-2 text-xs text-muted-foreground">Emoji = fan mood. Tap a player for the source.</p>
      )}
      {data.awaiting || !data[mode].length ? (
        <><p role="status" className="py-4 text-sm">
          {topFiveGap(data.history,data.matchweek) ?? explanations[weekState(data.history, data.matchweek)]}
        </p><WeekEvidence history={data.history} week={data.matchweek}/></>
      ) : (
        <ol className="divide-y">
          {data[mode].map((p) => (
            <li key={p.playerId} value={p.rank}>
              <a
                className="flex min-h-16 items-center gap-2 rounded-xl py-2 text-sm hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-emerald-600 motion-safe:transition-transform motion-safe:active:scale-[0.98]"
                href={p.evidenceUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className={`grid size-7 shrink-0 place-items-center rounded-lg text-base font-black italic tabular-nums ${p.rank === 1 ? 'bg-emerald-700 text-white dark:bg-emerald-300 dark:text-emerald-950' : 'text-muted-foreground'}`}>{p.rank}</span>
                <ClubLogo code={p.teamCode} size={28} />
                <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">
                  {p.playerName}
                  <span className="block text-xs text-muted-foreground">
                    {p.teamCode}{p.renormalized ? ' · No match rating' : ''}
                  </span>
                  {p.mood && p.evidenceUrl && (
                    <span className="block text-xs font-medium">
                      <LiveCount value={p.mood.positive}/> of <LiveCount value={p.mood.total}/> positive
                      {p.mood.early && <span className="text-amber-800 dark:text-amber-300"> · Early sample</span>}
                      {mode === 'trusted' && <span className="block text-muted-foreground">Support lower bound {p.mood.supportFloor}%</span>}
                    </span>
                  )}
                </span>
                {p.mood && p.evidenceUrl && (
                  <span role="img" aria-label={p.mood.label} className="grid size-12 shrink-0 place-items-center rounded-2xl bg-emerald-500/10 text-4xl leading-none">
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
        <p>Both boards show the same observed mood. Positive reactions count fully, mixed reactions half and negative reactions zero. Rank accounts for uncertainty separately. Below {data.policy.kappa} reactions the neutral prior outweighs the sample. The support lower bound uses the Wilson interval, not the emoji score.</p>
        <p>{mode === 'hyped' ? data.policy.composite : data.policy.trusted}</p>
        {mode === 'hyped' && <p>{data.policy.missingRating}</p>}
        <p>{mode === 'hyped' ? 'Overall score · 50% fans, 30% rating, 20% evidence' : 'Conservative estimate of fan support'}</p>
      </details>
    </section>
  )
}
