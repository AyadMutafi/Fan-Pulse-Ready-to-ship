'use client'
import { LiveCount } from './LiveNumbers'
import { useState } from 'react'
import type { HomeBoards } from '@/lib/home-boards'
import type { TOTWPlayerData } from '@/lib/totw-view'
import { compareXI, shapes, slots } from '@/lib/participation'
import { useWeekRanks } from './WeeklyRanks'

export function Trending({ data }: { data: HomeBoards }) {
  const [split, toggle] = useState(false)
  if (!data.choices?.length) return null
  const rows = split
    ? data.choices
        .filter((p) => p.positive && p.negative)
        .sort((a, b) => Math.min(b.positive, b.negative) - Math.min(a.positive, a.negative))
    : data.choices
  return (
    <section className="rounded-2xl border bg-card p-4">
      <h2 className="font-bold">Trending · MW {data.matchweek}</h2>
      <p className="text-xs text-muted-foreground">
        Weekly reactions · {data.provisional ? 'provisional' : 'archived'}
      </p>
      <div className="my-3 grid grid-cols-2 rounded-xl bg-muted p-1">
        {['Most discussed', 'Divided opinions'].map((label, i) => (
          <button
            key={label}
            aria-pressed={split === !!i}
            onClick={() => toggle(!!i)}
            className="min-h-11 rounded-lg text-sm font-bold aria-pressed:bg-emerald-700 aria-pressed:text-white"
          >
            {label}
          </button>
        ))}
      </div>
      {rows.slice(0, 3).map((p) => (
        <a
          key={p.id}
          href={p.source}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-12 items-center justify-between gap-2 border-t text-sm"
        >
          <b>
            {p.name} · {p.club}
          </b>
          <span>
            {split ? <><LiveCount value={p.positive}/> positive · <LiveCount value={p.negative}/> negative</> : <><LiveCount value={p.volume}/> reactions</>} ↗
          </span>
        </a>
      ))}
      {!rows.length && <p>No players with both positive and negative reactions yet.</p>}
    </section>
  )
}

export function PersonalXI({ week, team }: { week: number; team: TOTWPlayerData[] }) {
  const { data } = useWeekRanks(week)
  const [shape, setShape] = useState<(typeof shapes)[number]>('4-3-3')
  const [ids, setIds] = useState<string[]>([])
  const [notice, setNotice] = useState('')
  const pool = data?.choices
  if (!pool?.length) return null
  const result = compareXI(
    shape,
    ids,
    pool,
    team.map((p) => p.playerName + ' · ' + p.teamCode),
  )
  const text =
    result &&
    [
      'FanPulse · My XI · MW ' + week + ' · ' + shape,
      ...result.names,
      result.overlap + '/11 in common with Fans’ XI',
    ].join('\n')
  function download() {
    if (!result) return
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = 1920
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#022c22'
    ctx.fillRect(0, 0, 1080, 1920)
    ctx.fillStyle = '#6ee7b7'
    ctx.font = 'bold 52px sans-serif'
    ctx.fillText('FanPulse   /   MY XI   /   MW ' + week, 65, 150)
    ctx.fillText(shape + '   ·   ' + result.overlap + '/11 match Fans’ XI', 65, 260)
    ctx.fillStyle = 'white'
    ctx.font = 'bold 46px sans-serif'
    result.names.forEach((name, i) => ctx.fillText(slots(shape)[i] + '    ' + name, 65, 425 + 115 * i, 950))
    ctx.font = '36px sans-serif'
    ctx.fillText('Personal picks · ' + location.host, 65, 1820, 950)
    const a = document.createElement('a')
    a.href = canvas.toDataURL()
    a.download = 'my-xi-' + week + '.png'
    a.click()
  }
  return (
    <details className="my-3 rounded-2xl border bg-card p-4">
      <summary className="cursor-pointer font-bold">
        My XI vs Fans’ XI · {ids.filter(Boolean).length}/11
      </summary>
      <p className="my-2 text-sm">
        Pick from this week’s verified pool. Your picks stay on this page and never affect rankings.
      </p>
      <div className="flex gap-2">
        {shapes.map((s) => (
          <button
            className="min-h-11 flex-1 rounded-xl border aria-pressed:bg-emerald-700 aria-pressed:text-white"
            key={s}
            disabled={slots(s).some(
              (r) => pool.filter((p) => p.role === r).length < slots(s).filter((t) => t === r).length,
            )}
            aria-pressed={shape === s}
            onClick={() => {
              if (shape !== s) {
                setShape(s)
                setIds([])
                setNotice('')
              }
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {slots(shape).map((role, i) => (
        <label className="mt-2 flex items-center gap-3 text-sm" key={i}>
          {role}
          <select
            className="min-h-11 min-w-0 flex-1 rounded-lg border bg-background"
            value={ids[i] || ''}
            onChange={(e) => {
              const copy = [...ids]
              copy[i] = e.target.value
              setIds(copy)
              setNotice('')
            }}
          >
            <option value="">Choose player {i + 1}</option>
            {pool
              .filter((p) => p.role === role)
              .map((p) => (
                <option key={p.id} value={p.id} disabled={ids.includes(p.id) && ids[i] !== p.id}>
                  {p.name} · {p.club}
                </option>
              ))}
          </select>
        </label>
      ))}
      {result && text && (
        <div className="mt-4 grid gap-2">
          <strong>{result.overlap}/11 in common with Fans’ XI</strong>
          <button className="rounded-xl bg-emerald-700 p-3 text-white" onClick={download}>
            Save vertical image
          </button>
          <button
            className="min-h-11"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text)
                setNotice('Copied')
              } catch {
                setNotice('Use Save vertical image instead.')
              }
            }}
          >
            Copy my XI
          </button>
          <span role="status">{notice}</span>
        </div>
      )}
    </details>
  )
}
