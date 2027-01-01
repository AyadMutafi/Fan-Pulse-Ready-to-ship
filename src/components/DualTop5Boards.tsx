'use client'

import { LiveCount } from './LiveNumbers'
import { topFiveGap, explanations, weekState } from '@/lib/week-status'
import { useState } from 'react'
import { useWeekRanks } from './WeeklyRanks'
import { EvidencePanel, WeekEvidence } from './EvidencePanel'
import { ChevronDown, ExternalLink, MessageSquare, ShieldCheck, TrendingUp } from 'lucide-react'
import { displayScore, type BoardEntry } from '@/lib/boards-view'

type Mode = 'hyped' | 'trusted'

const MODES: { key: Mode; label: string }[] = [
  { key: 'hyped', label: 'Most Hyped' },
  { key: 'trusted', label: 'Most Trusted' },
]

function ComponentBar({ label, value }: { label: string; value: number | null }) {
  const missing = value === null
  const width = missing ? '100%' : `${Math.round((value as number) * 100)}%`
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[11px] font-semibold">
        <span className="text-muted-foreground">{label}</span>
        <span className={missing ? 'text-muted-foreground' : 'tabular-nums'}>
          {missing ? 'unavailable · weights renormalized' : `${Math.round((value as number) * 100)}%`}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          aria-hidden
          className={`h-full rounded-full ${missing ? 'bg-muted-foreground/30' : 'bg-emerald-600'}`}
          style={{ width }}
        />
      </div>
    </div>
  )
}

function BoardRow({
  entry,
  open,
  onToggle,
  accent,
  metric,
}: {
  entry: BoardEntry
  open: boolean
  onToggle: () => void
  accent: string
  metric: { value: string; caption: string }
}) {
  return (
    <li className="overflow-hidden rounded-2xl border bg-card">
      <button
        aria-expanded={open}
        aria-label={`${entry.rank}. ${entry.playerName}, ${entry.teamCode}, ${metric.value} ${metric.caption}, ${entry.reactions} reactions`}
        onClick={onToggle}
        className="flex w-full min-h-11 items-center gap-3 px-4 py-3 text-left hover:bg-muted/50"
      >
        <span
          aria-hidden
          className={`grid size-7 shrink-0 place-items-center rounded-lg text-xs font-black ${accent}`}
        >
          {entry.rank}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold">{entry.playerName}</span>
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {entry.teamCode} · {entry.position} · <LiveCount value={entry.reactions}/> reactions
          </span>
        </span>
        <span className="text-right">
          <span className="block text-base font-black tabular-nums">{metric.value}</span>
          <span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {metric.caption}
          </span>
        </span>
        <ChevronDown
          size={16}
          aria-hidden
          className={`shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="border-t px-4 py-3">
          <div className="grid gap-2.5">
            <ComponentBar label="Fan sentiment · shrunk (κ=30)" value={entry.sentiment} />
            <ComponentBar label="Evidence · Wilson lower bound" value={entry.evidence} />
            <ComponentBar label="Match rating" value={entry.rating} />
          </div>
          {entry.renormalized && (
            <p className="mt-2 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
              No provider match rating this week — remaining published weights renormalized, nothing imputed.
            </p>
          )}
          {entry.quote && <p className="mt-2 text-xs italic text-muted-foreground">“{entry.quote}”</p>}
          <a
            className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-emerald-700 underline dark:text-emerald-400"
            href={entry.evidenceUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Verified evidence <ExternalLink size={13} aria-hidden />
          </a>
        </div>
      )}
    </li>
  )
}

export default function DualTop5Boards({ matchweek }: { matchweek: number | null }) {
  const [mode, setMode] = useState<Mode>('hyped')
  const [openId, setOpenId] = useState<string | null>(null)
  const { data, isPending, isError, refetch } = useWeekRanks(matchweek)
  const current = data?.history?.weeks.find(row=>row.week===data.history?.lastWeek)
  const rows = data ? (mode === 'hyped' ? data.hyped : data.trusted) : []
  const accent =
    mode === 'hyped'
      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
      : 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400'
  return (
    <section aria-labelledby="top5-title" className="mt-10">
      {current && current.state!=='ranked' && current.week!==data?.matchweek &&
        <EvidencePanel key={current.week} stats={current} banner={current} />}
      <div className="flex items-center gap-2">
        <TrendingUp size={16} aria-hidden className="text-amber-600 dark:text-amber-400" />
        <h2 id="top5-title" className="text-sm font-black uppercase tracking-widest">
          Top 5 Boards {data && <>· MW {data.matchweek}</>}
        </h2>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        The pitch shows fan mood. These rankings also consider sample size and available match ratings.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1 text-xs font-black uppercase tracking-widest">
        {MODES.map(({ key, label }) => {
          const Icon = key === 'hyped' ? TrendingUp : ShieldCheck
          return (
            <button
              key={key}
              aria-pressed={mode === key}
              onClick={() => {
                setMode(key)
                setOpenId(null)
              }}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-xl uppercase ${
                mode === key
                  ? key === 'hyped'
                    ? 'bg-amber-500 text-black shadow-md'
                    : 'bg-emerald-700 text-white shadow-md'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon size={14} aria-hidden />
              {label}
            </button>
          )
        })}
      </div>
      {data?.provisional && (
        <p
          role="status"
          className="mt-3 inline-flex w-fit items-center rounded-full border border-amber-500/60 bg-amber-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-[.18em] text-amber-700 dark:text-amber-400"
        >
          Provisional · awaiting confirmation
        </p>
      )}
      {isPending ? (
        <p role="status" className="py-10 text-center text-sm">
          Checking fan reactions…
        </p>
      ) : isError && !data ? (
        <div role="alert" className="py-10 text-center text-sm">
          Couldn’t load the Top 5 boards.{' '}
          <button className="min-h-11 underline" onClick={() => refetch()}>
            Retry
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="mt-3 rounded-3xl border bg-amber-500/5 px-5 py-8 text-center">
          <MessageSquare className="mx-auto mb-3 size-8 text-amber-500" aria-hidden />
          <h3 className="text-base font-bold">No published Top 5</h3>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {topFiveGap(data?.history,data?.matchweek??matchweek??0) ?? explanations[weekState(data?.history, data?.matchweek ?? matchweek ?? 0)]}
          </p>
          <WeekEvidence history={data?.history} week={data?.matchweek}/>
        </div>
      ) : (
        <>
          <ul className="mt-3 grid gap-2">
            {rows.map((entry) => (
              <BoardRow
                key={entry.playerId}
                entry={entry}
                open={openId === entry.playerId}
                onToggle={() => setOpenId(openId === entry.playerId ? null : entry.playerId)}
                accent={accent}
                metric={{
                  value: displayScore(mode === 'hyped' ? entry.composite : entry.evidence),
                  caption: mode === 'hyped' ? 'composite' : 'trust floor',
                }}
              />
            ))}
          </ul>
          <details className="mt-4 rounded-2xl border bg-card px-4 py-3 text-xs">
            <summary className="cursor-pointer font-black uppercase tracking-widest text-muted-foreground">
              Published scoring policy
            </summary>
            <div className="mt-2 grid gap-1.5 text-muted-foreground">
              <p>
                <strong className="text-foreground">Composite · Most Hyped.</strong> {data?.policy.composite}
              </p>
              <p>
                <strong className="text-foreground">Most Trusted.</strong> {data?.policy.trusted}
              </p>
              <p>
                <strong className="text-foreground">Missing rating.</strong> {data?.policy.missingRating}
              </p>
            </div>
          </details>
        </>
      )}
    </section>
  )
}
