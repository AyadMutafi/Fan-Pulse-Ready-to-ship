'use client'

import { useEffect, useRef, useState } from 'react'
import { useWeeklyVotes } from './useWeeklyVotes'

import { Trophy, Clock, ChevronLeft, ChevronRight, Calendar, Share2 } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getTOTWCrestUrl } from '@/lib/totw-crests'
import { ratingRule, ratingLevels } from '@/lib/player-evaluation'
import { boardMood, FORMATION_ROWS, fetchTOTW, completeLineup, completeFanXI, type TOTWPlayerData, type TOTWResponse } from '@/lib/totw-view'
import { TOTWPulseDialog } from '@/components/TOTWPulseDialog'
import { FieldLines, WeeklyTile } from './WeeklyTile'
import { TOTWShareDialog } from '@/components/TOTWShareDialog'

type Reaction = NonNullable<ReturnType<typeof boardMood>>

function ClubLogo({ code, size }: { code: string; size: number }) {
  const [failed, setFailed] = useState(false)
  const url = getTOTWCrestUrl(code)
  if (!url || failed) return <span className="shrink-0 text-[10px]">{code}</span>
  return <img src={url} alt={code} width={size} height={size} className="shrink-0 object-contain" onError={() => setFailed(true)} />
}

function Mood({ rating }: { rating: Reaction }) {
  return <span role="img" aria-label={rating.label} title={rating.label} className="text-3xl leading-none">{rating.emoji}</span>
}

export default function TeamOfTheWeekTab() {
  const [request, setRequest] = useState<{ week: number | null; type: 'totw' | 'flops'; retry: number }>({ week: null, type: 'totw', retry: 0 })
  const [result, setResult] = useState<{ key: string; payload: TOTWResponse | null; error: string | null } | null>(null)
  const [selected, setSelected] = useState<TOTWPlayerData | null>(null)
  const [guide, setGuide] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const key = `${request.week}:${request.type}:${request.retry}`
  const loading = result?.key !== key
  const data = !loading ? result?.payload?.totw : null
  const error = !loading ? result?.error : null
  const matchweek = request.week ?? result?.payload?.matchweek ?? 0
  const personal = useWeeklyVotes(matchweek)
  const type = request.type
  const isFlops = type === 'flops'
  const players = data?.players ?? []
  const select = (week: number, side: 'totw' | 'flops') => setRequest({ week: Math.max(1, week), type: side, retry: 0 })

  useEffect(() => {
    const controller = new AbortController()
    fetchTOTW(request.week, request.type, controller.signal).then(payload => {
      if (!controller.signal.aborted) setResult({ key, payload, error: null })
    }).catch(err => {
      if (!controller.signal.aborted) {
        console.error('[TOTW] Load failed:', err)
        setResult({ key, payload: null, error: 'Team of the Week is temporarily unavailable. Please retry.' })
      }
    })
    const timer = setInterval(() => {
      if (document.hidden) return
      fetchTOTW(request.week, request.type, controller.signal).then(payload => {
        if (!controller.signal.aborted) setResult({ key, payload, error: null })
      }).catch(() => { /* Retain last good lineup on a transient failure. */ })
    }, 300_000)
    return () => { clearInterval(timer); controller.abort() }
  }, [key, request.week, request.type])

  // First record wins: duplicate slots must never duplicate a player on the pitch.
  const slots = new Map<number, { player: TOTWPlayerData; rating: Reaction | null }>()
  for (const player of players) {
    if (slots.has(player.order)) continue
    slots.set(player.order, { player, rating: boardMood(player) ?? null })
  }
  const lineup = [...slots.values()].sort((a, b) => a.player.order - b.player.order)
  const ready = completeLineup(players)
  const rated = completeFanXI(players)
  const title = isFlops ? 'Crisis Radar' : 'Pulse Elite'
  const ratedCount = lineup.filter(slot => slot.rating).length
  const returnFocus = () => trigger.current?.focus()
  function shareXI() {
    setSelected(null)
    setSharing(true)
  }


  const emojiGuide = (
    <section aria-label="Fan emoji guide" className="rounded-2xl border bg-card px-3 py-2">

      <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
        {ratingLevels.map(({ emoji, label }) => (
          <button type="button" key={label} aria-label={label} aria-pressed={guide === label}
            className="min-h-12 rounded-xl text-3xl hover:bg-muted aria-pressed:bg-muted aria-pressed:ring-1"
            onClick={() => setGuide(previous => previous === label ? null : label)}>
            {emoji}
          </button>
        ))}
      </div>
      <p role="status" className="mt-1 text-center text-xs text-muted-foreground">
        {guide ? `${guide} · ${ratedCount ? lineup.filter(slot => slot.rating?.label === guide).length + ' of ' + ratedCount + ' weighted ratings' : 'No weighted ratings yet'}` : 'Emoji guide · Tap a face to explore the rating scale.'}
      </p>
      <details className="mt-1 text-xs text-muted-foreground">
        <summary className="min-h-11 cursor-pointer py-3 text-center font-semibold">How ratings qualify</summary>
        {ratingRule} Each emoji covers one point out of ten, from 😡 to 🤩. Individual votes are separate.
      </details>
    </section>
  )

  return (
    <section className="mx-auto min-w-0 max-w-2xl space-y-4" aria-label="Team of the Week">
      <div className="grid grid-cols-2 gap-2 rounded-2xl border bg-card p-1">
        {(['totw', 'flops'] as const).map(side => (
          <button key={side} type="button" disabled={loading} onClick={() => select(matchweek, side)}
            aria-label={side === 'totw' ? 'Team of the Week' : 'Flops of the Week'}
            aria-pressed={side === type}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl text-xs font-black uppercase tracking-widest ${side !== type ? 'text-muted-foreground hover:bg-muted' : side === 'flops' ? 'bg-red-700 text-white shadow-md' : 'bg-[#073e2d] text-white shadow-md'}`}>
            <Trophy aria-hidden="true" className="size-4" /> {side === 'totw' ? 'Elite XI' : 'Crisis XI'}
          </button>
        ))}
      </div>
      {loading ? (
        <Card aria-label="Loading team" className="-mx-4 sm:mx-0">
          <CardContent className="space-y-5 p-2 sm:p-6">
            {FORMATION_ROWS.map((row, index) => <div key={index} className="flex justify-evenly">{row.map(slot => <Skeleton key={slot} className="size-12 rounded-full" />)}</div>)}
          </CardContent>
        </Card>
      ) : !data || players.length === 0 ? (
        <Card><CardContent className="space-y-3 p-6 text-center">
          <Clock className="mx-auto size-8 text-muted-foreground" />
          <p role="status">{error ?? (matchweek > 0 ? `No XI available for Matchweek ${matchweek} yet.` : 'Awaiting EPL match data.')}</p>
          {!error && request.week !== null && <Button variant="outline" className="min-h-11" onClick={() => setRequest({ week: null, type, retry: 0 })}>View latest XI</Button>}
          {error && <Button className="min-h-11" onClick={() => setRequest(previous => ({ ...previous, retry: previous.retry + 1 }))}>Retry</Button>}
        </CardContent></Card>
      ) : (
        <>
          <div data-testid={ready ? 'totw-pitch' : undefined} className="space-y-3">
            <header className="text-center">
              <h1 className={`text-[clamp(2.1rem,9.2vw,3rem)] font-black uppercase italic leading-none tracking-tighter ${isFlops ? 'text-red-600 dark:text-red-400' : 'text-foreground'}`}>{title}</h1>
              <p className="mt-2 flex items-center justify-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-muted-foreground">
                <span className="h-px w-6 bg-current" />{isFlops ? 'Flops' : 'Team'} of the Week · Matchweek {matchweek}<span className="h-px w-6 bg-current" />
              </p>
            </header>
            {ready && (
              <div className={`relative isolate overflow-hidden rounded-[2rem] border-2 text-white shadow-lg ${isFlops ? 'border-red-400/50 bg-red-950' : 'border-emerald-500/50 bg-[#073e2d]'}`}>
                <div aria-hidden="true" className="absolute inset-0 bg-[repeating-linear-gradient(0deg,transparent_0_10%,rgb(255_255_255_/_0.035)_10%_20%)]" />
                <FieldLines />
                <div className="relative grid h-[clamp(27rem,117vw,38rem)] grid-rows-4 px-1 py-2">
                  {[...FORMATION_ROWS].reverse().map(row => (
                    <div key={row[0]} className="flex items-center justify-evenly">
                      {[...row].reverse().map(order => {
                        const slot = slots.get(order)
                        if (!slot) return null
                        const { player, rating } = slot
                        const mine = !rating ? personal(player) : undefined
                        const offset = order === 9 ? '-translate-y-2' : [8,10,5,7].includes(order) ? 'translate-y-2' : [2,3].includes(order) ? 'translate-y-1' : ''
                        return (
                          <button key={order} type="button" aria-haspopup="dialog"
                            className={`group flex min-h-11 w-1/4 min-w-0 max-w-32 flex-col items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-white ${offset}`}
                            onClick={event => { trigger.current = event.currentTarget; setSelected(player) }}>
                            <WeeklyTile player={player} reaction={rating ?? mine} personal={!!mine} flops={isFlops} highlighted={guide !== null && rating?.label === guide} />
                            <span className="max-w-[97%] truncate rounded-full bg-white px-1.5 py-1 text-[clamp(0.57rem,2.5vw,0.75rem)] font-black uppercase leading-tight tracking-tight text-[#102e26] shadow-sm" title={player.playerName}>
                              <span className="sr-only">{player.playerName} · {player.teamCode} · {player.position}</span>
                              <span aria-hidden="true">{player.playerName.trim().split(/\s+/).at(-1)}</span>
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-x-2 text-center text-xs text-muted-foreground" role="status">
              {!rated && <strong className="text-foreground">Provisional XI</strong>}
              <span>{data.formation} · {ratedCount} of {lineup.length} weighted ratings</span>
            </div>
            {!rated && <p className="text-center text-xs text-muted-foreground">Tap a tile for available votes. “You” marks a private reaction.</p>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-1 rounded-2xl border bg-card px-1">
            <Button variant="ghost" size="sm" aria-label="Previous matchweek" disabled={matchweek <= 1} onClick={() => select(matchweek - 1, type)} className="min-h-11 min-w-11"><ChevronLeft /></Button>
            <span className="flex items-center gap-1 text-xs font-bold"><Calendar className="size-4" /> MW {matchweek}</span>
            <Button variant="ghost" size="sm" aria-label="Next matchweek" disabled={matchweek >= 38} onClick={() => select(matchweek + 1, type)} className="min-h-11 min-w-11"><ChevronRight /></Button>
            <Button variant="ghost" size="sm" disabled={!ready} onClick={event => { trigger.current = event.currentTarget; shareXI() }} className="min-h-11"><Share2 /> Share XI</Button>
          </div>
          {emojiGuide}
          <Card data-testid="totw-ranking">
            <CardContent className="p-3 sm:p-5">
              <h3 className="text-lg font-bold">{rated ? (isFlops ? 'Worst XI' : 'Best XI') : (isFlops ? 'Flops preview' : 'Team preview')} — Matchweek {matchweek}</h3>
              <p className="mb-2 text-xs text-muted-foreground">{rated ? 'Weighted ratings in formation order' : ratedCount ? `${ratedCount} of 11 weighted ratings · Tap for evidence` : 'Provisional picks from FPL data and club results · Tap for details'}</p>
              <ul className="divide-y divide-border">
                {lineup.map(({ player, rating }) => (
                  <li key={player.order}>
                    <button type="button" aria-haspopup="dialog" onClick={event => { trigger.current = event.currentTarget; setSelected(player) }} className="flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-md px-1 py-2.5 text-left hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring">
                      <ClubLogo key={player.teamCode} code={player.teamCode} size={24} />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-semibold">{player.playerName}</span>
                        <span className="block text-xs leading-relaxed text-muted-foreground">{player.teamCode} · {player.position}{rating && player.matchInfo ? ` · ${player.matchInfo}` : ''}</span>
                      </span>
                      <span className="w-32 shrink-0 text-right sm:w-36">
                        {rating ? <Mood rating={rating} /> : (
                          <span id={`club-result-${player.order}`} className="block text-xs font-semibold tabular-nums">{player.matchInfo || 'Details'}</span>
                        )}
                      </span>
                      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      )}
      {selected && <TOTWPulseDialog flops={isFlops} player={selected} matchweek={matchweek} onClose={() => setSelected(null)} onReturnFocus={returnFocus} onShare={ready ? shareXI : undefined} />}
      {sharing && data && <TOTWShareDialog data={data} onClose={() => setSharing(false)} onReturnFocus={returnFocus} />}
    </section>
  )
}
