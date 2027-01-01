import { labels, type EvidenceStats } from '@/lib/week-status'
import type { BoardHistory } from '@/lib/board-history'

type Row = BoardHistory['weeks'][number]

export function WeekEvidence({history,week}:{history?:BoardHistory;week?:number}) {
  const row=history?.weeks.find(item=>item.week===week)
  return row?.state==='ranked' ? null : <EvidencePanel stats={row}/>
}

export function EvidencePanel({stats,banner}:{stats?:EvidenceStats;banner?:Row}) {
  const missing='not yet scanned'
  const metrics=[
    ['Candidate links scanned',stats?.candidates],
    ['X originals examined',stats?.originals],
    ['Discussion starters excluded',stats?.anchors],
    ['Verified players',stats?.verifiedPlayers==null ? null : stats.verifiedPlayers+' of 5 needed'],
  ] as const
  const panel=<div className="rounded-xl border bg-card p-3 text-left text-xs">
    <h3 className="font-bold">Evidence check</h3>
    <dl className="mt-2 space-y-1 tabular-nums">
      {metrics.map(([name,value])=><div key={name} className="flex justify-between gap-2">
        <dt className="text-muted-foreground">{name}</dt><dd className="shrink-0 font-semibold">{value??missing}</dd>
      </div>)}
      <dt className="pt-1 text-muted-foreground">Last successful scan</dt>
      <dd>{stats?.lastSuccessfulScan ? <time dateTime={stats.lastSuccessfulScan}>{stats.lastSuccessfulScan}</time> : missing}</dd>
    </dl>
    <a href="/privacy#evidence" className="mt-1 inline-flex min-h-11 items-center font-bold underline">How evidence works</a>
  </div>
  if(!banner)return panel
  return <details className="mb-3 rounded-xl border bg-card px-3 text-xs">
    <summary className="cursor-pointer py-3 font-semibold">
      MW {banner.week} · {banner.finishedAt && 'Full time · '}{labels[banner.state]} <span className="underline">See why</span>
    </summary>
    <div className="pb-3">{panel}</div>
  </details>
}
