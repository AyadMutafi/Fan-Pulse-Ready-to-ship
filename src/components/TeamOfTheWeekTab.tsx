'use client'

import { useEffect, useRef, useState } from 'react'
import { evidencedRating, type FanRating } from '@/lib/fan-rating'

import { Trophy, Clock, ChevronLeft, ChevronRight, Calendar, Share2 } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getTOTWCrestUrl } from '@/lib/totw-crests'
import { FORMATION_ROWS, fetchTOTW, completeLineup, getInitials, completeFanXI, playerMoods, type TOTWPlayerData, type TOTWResponse } from '@/lib/totw-view'
import { TOTWPulseDialog } from '@/components/TOTWPulseDialog'
import { TOTWShareDialog } from '@/components/TOTWShareDialog'

function ClubLogo({ code, size }: { code: string; size: number }) {
  const [failed, setFailed] = useState(false)
  const url = getTOTWCrestUrl(code)
  if (!url || failed) return <span className="shrink-0 text-[10px]">{code}</span>
  return <img src={url} alt={code} width={size} height={size} className="shrink-0 object-contain" onError={() => setFailed(true)} />
}

function Portrait({ player }: { player: TOTWPlayerData }) {
  const [failed, setFailed] = useState(false)
  const src = player.photoUrl
  if (!failed && src && /^(?:https:\/\/upload\.wikimedia\.org\/|\/[a-zA-Z0-9])/.test(src)) {
    return <img src={src} alt="" className="size-full rounded-xl object-cover object-top" onError={() => setFailed(true)} />
  }
  return <span className="text-lg font-black text-[#102e26]">{getInitials(player.playerName)}</span>
}

function Mood({ rating }: { rating: FanRating }) {
  return <span role="img" aria-label={rating.label} title={rating.label} className="text-xl leading-none">{rating.emoji}</span>
}

export default function TeamOfTheWeekTab() {
  const [request, setRequest] = useState<{ week: number | null; type: 'totw' | 'flops'; retry: number }>({ week: null, type: 'totw', retry: 0 })
  const [result, setResult] = useState<{ key: string; payload: TOTWResponse | null; error: string | null } | null>(null)
  const [selected, setSelected] = useState<TOTWPlayerData | null>(null)
  const [sharing, setSharing] = useState(false)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const key = `${request.week}:${request.type}:${request.retry}`
  const loading = result?.key !== key
  const data = !loading ? result?.payload?.totw : null
  const error = !loading ? result?.error : null
  const matchweek = request.week ?? result?.payload?.matchweek ?? 0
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
    return () => controller.abort()
  }, [key, request.week, request.type])

  // First record wins: duplicate slots must never duplicate a player on the pitch.
  const slots = new Map<number, { player: TOTWPlayerData; rating: FanRating | null }>()
  for (const player of players) {
    if (slots.has(player.order)) continue
    slots.set(player.order, { player, rating: evidencedRating(player.sentiment, player.evidenceUrl) })
  }
  const lineup = [...slots.values()].sort((a, b) => a.player.order - b.player.order)
  const ready = completeLineup(players)
  const rated = completeFanXI(players)
  const title = rated ? (isFlops ? 'Crisis Radar' : 'Pulse Elite') : 'Provisional XI'
  const ratedCount = lineup.filter(slot => slot.rating).length
  const returnFocus = () => trigger.current?.focus()
  function shareXI() {
    setSelected(null)
    setSharing(true)
  }


  return (
    <section className="min-w-0 space-y-6" aria-label="Team of the Week">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">{isFlops ? 'Flops of the Week' : 'Team of the Week'}</h1>
          <p className="text-sm text-muted-foreground">{rated ? 'Eleven fan ratings. Tap a player to see the evidence.' : 'Tap a player for match details. Only verified fan ratings show an emoji.'}</p>
        </div>
        <Button variant="outline" className="min-h-11 max-w-full" disabled={loading || !ready} onClick={event => { trigger.current = event.currentTarget; shareXI() }}>
          <Share2 className="size-4" /> Share {isFlops ? 'Flops' : 'Team'} of the Week
        </Button>
      </header>
      {/* Toggle: TOTW / Flops */}
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-medium">Fan emoji guide</summary>
        <p>Each rating reflects verified fan reactions to a player this matchweek, on a scale of 0–100.</p>
        <ul className="mt-2 flex flex-wrap gap-3">
          {playerMoods.map(({ floor, emoji, label }, index) => (
            <li key={label}>
              <span role="img" aria-label={label}>{emoji}</span> {floor}–{index ? playerMoods[index - 1].floor - 1 : 100} · {label}
            </li>
          ))}
        </ul>
        <p className="mt-2">Each player needs 20 eligible posts from at least 10 authors and 75% coverage of scheduled collection windows. Match results never determine a mood.</p>
      </details>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={type === 'totw' ? 'default' : 'outline'}
          size="sm"
          disabled={loading}
          onClick={() => select(matchweek, 'totw')}
          aria-pressed={type === 'totw'}
          className={`flex min-h-11 items-center gap-1.5 ${type === 'totw' ? 'text-white' : 'border-[#E0E0E0] dark:border-white/10'}`}
          style={type === 'totw' ? { backgroundColor: '#073e2d' } : undefined}
        >
          <Trophy className="size-3.5" />
          Team of the Week
        </Button>
        <Button
          variant={type === 'flops' ? 'default' : 'outline'}
          size="sm"
          disabled={loading}
          onClick={() => select(matchweek, 'flops')}
          aria-pressed={type === 'flops'}
          className={`flex min-h-11 items-center gap-1.5 ${
            type === 'flops'
              ? 'bg-red-700 text-white hover:bg-[#DC2626]'
              : 'border-[#E0E0E0] dark:border-white/10'
          }`}
        >
          <Trophy aria-hidden="true" className="size-3.5" />
          Flops of the Week
        </Button>
      </div>

      {/* Matchweek selector */}
      <div className="flex items-center justify-between glass-card border-[#E0E0E0]/50 dark:border-white/5 rounded-xl p-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => select(Math.max(1, matchweek - 1), type)}
          disabled={loading || matchweek <= 1}
          className="flex min-h-11 items-center gap-1"
        >
          <ChevronLeft className="size-4" />
          Prev
        </Button>
        <div className="flex items-center gap-2 text-sm font-semibold text-[#1A1A1A] dark:text-white">
          <Calendar className="size-4" style={{ color: '#00A862' }} />
          Matchweek {matchweek > 0 ? matchweek : '—'}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => select(Math.min(38, matchweek + 1), type)}
          disabled={loading || matchweek >= 38}
          className="flex min-h-11 items-center gap-1"
        >
          Next
          <ChevronRight className="size-4" />
        </Button>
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
          {ready && <Card data-testid="totw-pitch" className={`-mx-4 overflow-hidden border sm:mx-0 ${isFlops ? 'border-red-500/40 shadow-[0_8px_32px_-12px_#EF4444]' : 'border-emerald-500/40 shadow-[0_8px_32px_-12px_#00A862]'}`}>
            <CardContent className="p-2 sm:p-5">
              <div className="mb-3 flex items-center justify-between px-2 text-xs font-semibold">
                <div><h2 className={`text-2xl font-black uppercase italic tracking-tight ${isFlops ? 'text-red-700 dark:text-red-400' : 'text-emerald-800 dark:text-emerald-300'}`}>{title}</h2>
                  <p className="text-muted-foreground">{isFlops ? 'Flops' : 'Team'} of the Week · Matchweek {matchweek}</p>
                </div><span>{data.formation}</span>
              </div>
              {!rated && <p className="mb-3 px-2 text-xs text-muted-foreground" role="status">
                {ratedCount ? `${ratedCount} of 11 fan ratings verified` : 'Based on FPL data and club results · No verified fan ratings yet'}
              </p>}
              <div className={`relative rounded-xl border border-white/20 py-7 text-white ${isFlops ? 'bg-red-950' : 'bg-[#073e2d]'}`}>
                <div aria-hidden="true" className="pointer-events-none absolute inset-3 rounded border border-white/15"><div className="absolute inset-x-0 top-1/2 border-t border-white/15" /><div className="absolute left-1/2 top-1/2 size-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15" /></div>
                <div className="relative space-y-5 sm:space-y-7">
                  {[...FORMATION_ROWS].reverse().map((row, ri) => (
                    <div key={ri} className="flex justify-evenly gap-0">
                      {row.map(order => {
                        const slot = slots.get(order)
                        if (!slot) return null
                        const { player, rating } = slot
                        return (
                          <button key={order} type="button" aria-haspopup="dialog" className="group flex min-h-11 w-1/4 max-w-32 min-w-0 flex-col items-center gap-1 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" onClick={event => { trigger.current = event.currentTarget; setSelected(player) }}>
                            <span className={`relative mb-1 grid size-12 place-items-center rounded-2xl border-2 bg-white shadow-md sm:size-16 ${isFlops ? 'border-red-400' : 'border-emerald-400'}`}>
                              <span aria-hidden="true" className="grid size-full place-items-center overflow-hidden rounded-xl">
                                <Portrait key={player.photoUrl} player={player} />
                              </span>
                              {rating && <span className="absolute -left-2 -top-2 rounded-full bg-white p-0.5"><Mood rating={rating} /></span>}
                              <span className="absolute -bottom-2 -right-2 grid min-h-6 min-w-6 place-items-center rounded-full bg-white p-0.5 text-[#102e26] shadow">
                                <ClubLogo key={player.teamCode} code={player.teamCode} size={20} />
                              </span>
                            </span>
                            <span className="max-w-full truncate rounded-full sm:text-sm bg-white px-2 py-0.5 text-[11px] font-bold text-[#102e26]" title={player.playerName}>
                              <span className="sr-only">{player.playerName} · {player.position}</span>
                              <span aria-hidden="true">{player.playerName.trim().split(/\s+/).at(-1)}</span>
                            </span>
                            <span aria-hidden="true" className="text-[10px] font-semibold tracking-wide">{player.teamCode} · {player.position}</span>
                          </button>
                        )
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>}
          <Card data-testid="totw-ranking">
            <CardContent className="p-3 sm:p-5">
              <h3 className="text-lg font-bold">{rated ? (isFlops ? 'Worst XI' : 'Best XI') : (isFlops ? 'Flops preview' : 'Team preview')} — Matchweek {matchweek}</h3>
              <p className="mb-2 text-xs text-muted-foreground">{rated ? 'Fan ratings in formation order' : ratedCount ? `${ratedCount} of 11 ratings verified · Tap for evidence` : 'Provisional picks from FPL data and club results · Tap for details'}</p>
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
      {selected && <TOTWPulseDialog player={selected} matchweek={matchweek} onClose={() => setSelected(null)} onReturnFocus={returnFocus} onShare={ready ? shareXI : undefined} />}
      {sharing && data && <TOTWShareDialog data={data} onClose={() => setSharing(false)} onReturnFocus={returnFocus} />}
    </section>
  )
}
