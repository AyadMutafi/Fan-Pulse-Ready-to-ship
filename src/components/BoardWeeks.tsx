'use client'

import { useRef } from 'react'
import type { BoardHistory } from '@/lib/board-history'
import { labels, weekState } from '@/lib/week-status'

export function BoardWeeks({history, week, choose, xi = false}: {
  history?: BoardHistory
  week: number
  choose: (week: number | null) => void
  xi?: boolean
}) {
  const menu = useRef<HTMLDetailsElement>(null)
  if (!history?.lastWeek) return null
  const current = history.lastWeek
  const latest = history.available[0]
  const weeks = history.weeks ?? []
  const archive = weeks.filter(row=>row.week!==current && row.week!==latest)
  const completed = weeks.filter(row=>row.finishedAt || row.state==='ranked')
  const status = (w:number) => {
    const state = weekState(history,w)
    return xi && state==='ranked' ? 'XI ready' : labels[state]
  }
  function select(w:number) {
    if (menu.current?.open) {
      menu.current.open = false
      menu.current.querySelector('summary')?.focus()
    }
    choose(w === (xi ? current : latest) ? null : w)
  }
  const button = 'min-h-12 flex-1 rounded-xl border px-2 py-1 text-xs font-semibold aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10 aria-pressed:text-emerald-800 dark:aria-pressed:text-emerald-300'
  return (
    <nav aria-label="Matchweek" className="my-3 space-y-2 text-left">
      <div className="flex gap-2">
        {!!latest && (
          <button className={button} aria-pressed={week===latest} onClick={()=>select(latest)}>
            Latest {xi?'XI':'ranked'} · MW {latest}<span className="block text-[11px] font-normal">View {xi?'lineup':'rankings'}</span>
          </button>
        )}
        {latest!==current && (
          <button className={button} aria-pressed={week===current} onClick={()=>select(current)}>
            {history.weeks?.find(row=>row.week===current)?.active?'Current':'Latest week'} · MW {current}
            <span className="block text-[11px] font-normal">{history.weeks?.find(row=>row.week===current)?.finishedAt?'Full time':status(current)}</span>
          </button>
        )}
      </div>
      <details ref={menu} className="rounded-xl border px-3 text-xs">
        <summary className="cursor-pointer py-3.5 font-bold">Season archive · {completed.filter(w=>w.state==='ranked').length} of {completed.length} completed weeks ranked</summary>
        <ol className="divide-y">
          {archive.map(row=><li key={row.week}>
            <button className="flex min-h-11 w-full items-center justify-between gap-2 aria-pressed:font-bold aria-pressed:text-emerald-600"
              aria-pressed={week===row.week} onClick={()=>select(row.week)}>
              <span>MW {row.week}</span><span>{status(row.week)}{row.state==='partial' ? ' · '+history.coverage[row.week]+' verified' : ''}</span>
            </button>
          </li>)}
        </ol>
      </details>
    </nav>
  )
}
