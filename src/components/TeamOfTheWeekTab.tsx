'use client'

import { useEffect, useRef, useState } from 'react'
import { evidencedRating, ratingLabel, type FanRating } from '@/lib/fan-rating'
import { FanRatingDisplay } from '@/components/FanRatingDisplay'
import { Trophy, Clock, ChevronLeft, ChevronRight, Calendar, Share2 } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getTOTWCrestUrl } from '@/lib/totw-crests'
import { FORMATION_ROWS, fetchTOTW, getInitials, TOTW_AWAITING_REACTIONS, xiMoodCaption, playerMoods, type TOTWPlayerData, type TOTWResponse } from '@/lib/totw-view'
import { TOTWPulseDialog } from '@/components/TOTWPulseDialog'
import { TOTWShareDialog } from '@/components/TOTWShareDialog'

function ClubLogo({ code, size }: { code: string; size: number }) {
  const [failed, setFailed] = useState(false)
  const url = getTOTWCrestUrl(code)
  if (!url || failed) return <span className="shrink-0 text-[10px]">{code}</span>
  return <img src={url} alt={code} width={size} height={size} className="shrink-0 object-contain" onError={() => setFailed(true)} />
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
  const returnFocus = () => trigger.current?.focus()
  function shareXI() {
    setSelected(null)
    setSharing(true)
  }


  return (
    <section className="min-w-0 space-y-6" aria-label="Team of the Week">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="text-2xl font-bold tracking-tight">{isFlops ? 'Flops of the Week' : 'Team of the Week'}</h2>
          <p className="text-sm text-muted-foreground">Fan emojis reflect this matchweek’s verified reactions.</p>
        </div>
        <Button variant="outline" className="min-h-11 max-w-full" disabled={loading || players.length === 0} onClick={event => { trigger.current = event.currentTarget; shareXI() }}>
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
        <p className="mt-2">Players without enough evidence have no emoji. Match results are shown separately.</p>
      </details>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={type === 'totw' ? 'default' : 'outline'}
          size="sm"
          disabled={loading}
          onClick={() => select(matchweek, 'totw')}
          aria-pressed={type === 'totw'}
          className={`flex min-h-11 items-center gap-1.5 ${type === 'totw' ? 'text-white' : 'border-[#E0E0E0] dark:border-white/10'}`}
          style={type === 'totw' ? { backgroundColor: '#00A862' } : undefined}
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
              ? 'bg-[#EF4444] text-white hover:bg-[#DC2626]'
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
          {!error && <p className="text-sm text-muted-foreground">{TOTW_AWAITING_REACTIONS}</p>}
          {error && <Button className="min-h-11" onClick={() => setRequest(previous => ({ ...previous, retry: previous.retry + 1 }))}>Retry</Button>}
        </CardContent></Card>
      ) : (
        <>
          <Card data-testid="totw-pitch" className={`-mx-4 overflow-hidden border sm:mx-0 ${isFlops ? 'border-red-500/40 shadow-[0_8px_32px_-12px_#EF4444]' : 'border-emerald-500/40 shadow-[0_8px_32px_-12px_#00A862]'}`}>
            <CardContent className="p-2 sm:p-5">
              <div className="mb-3 flex items-center justify-between px-2 text-xs font-semibold">
                <span>{isFlops ? 'Worst' : 'Best'} XI · Matchweek {matchweek}</span><span>{data.formation}</span>
              </div>
              <div className="relative rounded-xl border border-white/20 bg-[#073e2d] py-5 text-white">
                <div aria-hidden="true" className="pointer-events-none absolute inset-3 rounded border border-white/15"><div className="absolute inset-x-0 top-1/2 border-t border-white/15" /><div className="absolute left-1/2 top-1/2 size-24 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15" /></div>
                <div className="relative space-y-5 sm:space-y-7">
                  {FORMATION_ROWS.map((row, ri) => (
                    <div key={ri} className="flex justify-evenly gap-0">
                      {row.map(order => {
                        const slot = slots.get(order)
                        if (!slot) return <div key={order} className="flex w-[72px] items-center justify-center text-xs text-white/60">Awaiting</div>
                        const { player, rating } = slot
                        return (
                          <button key={order} type="button" aria-label={`View pulse breakdown for ${player.playerName}${rating ? `. ${ratingLabel(rating)}` : ''}`} aria-haspopup="dialog" className="group flex min-h-11 w-[72px] flex-none flex-col items-center gap-1 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" onClick={event => { trigger.current = event.currentTarget; setSelected(player) }}>
                            <span className={`relative flex size-12 items-center justify-center rounded-full border-2 bg-[#102e26] text-sm font-bold sm:size-14 ${isFlops ? 'border-red-400' : 'border-emerald-400'}`}>
                              <span className="absolute" aria-hidden="true">{getInitials(player.playerName)}</span>
                              {player.photoUrl ? <img src={player.photoUrl} alt="" className="relative size-full rounded-full object-cover" onError={event => { event.currentTarget.hidden = true }} /> : null}
                              {rating && <FanRatingDisplay rating={rating} corner />}
                            </span>
                            <span className="w-[72px] truncate text-center text-[11px] font-semibold" title={player.playerName}>{player.playerName}</span>
                            <span className="flex items-center gap-1 text-[10px] text-white/80"><ClubLogo key={player.teamCode} code={player.teamCode} size={16} />{player.position}</span>
                          </button>
                        )
                      })}
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-3 rounded-lg border bg-muted/40 px-3 py-2.5 text-center">
                <p className="text-sm font-semibold">{xiMoodCaption(data)}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{lineup.some(({ rating }) => rating) ? 'Tap a player for the matchweek evidence.' : 'This lineup has club context only. Fan verdicts are pending.'}</p>
              </div>
            </CardContent>
          </Card>
          <Card data-testid="totw-ranking">
            <CardContent className="p-3 sm:p-5">
              <h3 className="text-lg font-bold">{isFlops ? 'Worst' : 'Best'} XI — Matchweek {matchweek}</h3>
              <p className="mb-2 text-xs text-muted-foreground">Lineup in formation order</p>
              <ul className="divide-y divide-border">
                {lineup.map(({ player, rating }) => (
                  <li key={player.order}>
                    <button type="button" aria-haspopup="dialog" aria-label={`View ${player.playerName} details${rating ? `. ${ratingLabel(rating)}` : ''}`} onClick={event => { trigger.current = event.currentTarget; setSelected(player) }} className="flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-md px-1 py-2.5 text-left hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring">
                      <ClubLogo key={player.teamCode} code={player.teamCode} size={24} />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-semibold">{player.playerName}</span>
                        <span className="block text-xs leading-relaxed text-muted-foreground">{player.teamCode} · {player.position}{player.matchInfo ? ` · ${player.matchInfo}` : ''}</span>
                      </span>
                      <span className="w-32 shrink-0 text-right sm:w-36">
                        {rating ? <FanRatingDisplay rating={rating} /> : (
                          <span className="block text-xs text-muted-foreground">{TOTW_AWAITING_REACTIONS}</span>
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
      {selected && <TOTWPulseDialog player={selected} matchweek={matchweek} onClose={() => setSelected(null)} onReturnFocus={returnFocus} onShare={shareXI} />}
      {sharing && data && <TOTWShareDialog data={data} onClose={() => setSharing(false)} onReturnFocus={returnFocus} />}
    </section>
  )
}
