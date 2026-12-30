'use client'

import { useRef } from 'react'
import type { BoardHistory } from '@/lib/board-history'
import { labels, orderedWeeks, weekState } from '@/lib/week-status'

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
  const weeks = orderedWeeks(history.weeks ?? [])
  const archive = weeks.filter(row=>row.state==='archive')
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
  const grid = (rows:typeof weeks) => (
    <div className="grid grid-cols-3 gap-1 pb-2">
      {rows.map(({week:w,state})=>(
        <button key={w} aria-label={'Matchweek '+w+' · '+status(w)} aria-pressed={w===week}
          onClick={()=>select(w)}
          className={'min-h-12 rounded-lg p-1 text-sm font-bold aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-emerald-600 '+
            (state==='ranked'?'bg-emerald-700 text-white':state==='partial'?'bg-amber-500/10 text-amber-900 dark:text-amber-300':'bg-muted text-muted-foreground')}>
          {w}<span className="block text-[11px] font-medium leading-tight">{status(w)}</span>
        </button>
      ))}
    </div>
  )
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
            <span className="block text-[11px] font-normal">{status(current)}</span>
          </button>
        )}
      </div>
      <details ref={menu} className="rounded-xl border px-3 text-xs">
        <summary className="cursor-pointer py-3.5 font-bold">All matchweeks · MW {week} · {status(week)}</summary>
        {grid(weeks.filter(row=>row.state!=='archive'))}
        {!!archive.length && (
          <details className="border-t">
            <summary className="cursor-pointer py-3.5 font-semibold">Not collected — season archive ({archive.length})</summary>
            {grid(archive)}
          </details>
        )}
      </details>
    </nav>
  )
}
