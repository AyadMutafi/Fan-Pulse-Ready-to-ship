'use client'

import { useRef } from 'react'
import type { BoardHistory } from '@/lib/board-history'

export function BoardWeeks({history, week, choose, xi = false}: {
  history?: BoardHistory
  week: number
  choose: (week: number | null) => void
  xi?: boolean
}) {
  const archive = useRef<HTMLDetailsElement>(null)
  if (!history?.lastWeek) return null
  const current = history.lastWeek
  const latest = history.available[0]
  const weeks = Array.from({length: current}, (_,i) => current-i)
  const status = (w:number) => history.available.includes(w) ? (xi ? 'XI ready' : 'Ranked')
    : history.coverage[w] ? 'Partial' : 'Waiting'
  const select = (w:number) => {
    if (archive.current?.open) {
      archive.current.open = false
      archive.current.querySelector('summary')?.focus()
    }
    choose(w === current ? null : w)
  }
  const button = 'min-h-12 flex-1 rounded-xl border px-2 py-1 text-xs font-semibold aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10 aria-pressed:text-emerald-800 dark:aria-pressed:text-emerald-300'
  return (
    <nav aria-label="Matchweek" className="my-3 space-y-2 text-left">
      <div className="flex gap-2">
        <button className={button} aria-pressed={week===current} onClick={()=>select(current)}>
          Current · MW {current}<span className="block text-[11px] font-normal">{status(current)}</span>
        </button>
        {!!latest && latest!==current && (
          <button className={button} aria-pressed={week===latest} onClick={()=>select(latest)}>
            Latest {xi?'XI':'Top 5'} · MW {latest}<span className="block text-[11px] font-normal">View {xi?'lineup':'rankings'}</span>
          </button>
        )}
      </div>
      <details ref={archive} className="rounded-xl border px-3 text-xs">
        <summary className="cursor-pointer py-3.5 font-bold">All matchweeks · MW {week} · {status(week)}</summary>
        <div className="grid grid-cols-5 gap-1 pb-2">
          {weeks.map(w=>(
            <button key={w} aria-label={'Matchweek '+w+' · '+status(w)} aria-pressed={w===week}
              onClick={()=>select(w)}
              className={'min-h-11 rounded-lg text-sm font-bold aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-emerald-600 '+
                (history.available.includes(w)?'bg-emerald-700 text-white':history.coverage[w]?'bg-amber-500/10 text-amber-900 dark:text-amber-300':'bg-muted text-muted-foreground')}>
              {w}<span className="block text-[10px] font-normal">{status(w)}</span>
            </button>
          ))}
        </div>
        <p className="pb-3 text-muted-foreground">Partial weeks have verified sources to explore. Waiting weeks have no published {xi?'lineup':'ranking'}.</p>
      </details>
    </nav>
  )
}
