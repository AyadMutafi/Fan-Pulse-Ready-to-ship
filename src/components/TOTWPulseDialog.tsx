'use client'

import { useRef } from 'react'
import { Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { WeeklyBallot } from './PlayerBallot'
import { evidencedRating } from '@/lib/fan-rating'
import type { TOTWPlayerData } from '@/lib/totw-view'

interface Props {
  player: TOTWPlayerData
  matchweek: number
  onClose: () => void
  onReturnFocus: () => void
  onShare?: () => void
}

export function TOTWPulseDialog({ player, matchweek, onClose, onReturnFocus, onShare }: Props) {
  const sharing = useRef(false)
  const mood = evidencedRating(player.sentiment, player.evidenceUrl)
  const results = player.matchInfo ? player.matchInfo.split(' · ') : []

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent mobileSheet onCloseAutoFocus={event => {
        event.preventDefault()
        if (!sharing.current) onReturnFocus()
      }}>
        <DialogHeader className="px-7 text-center sm:text-center">
          {mood && <div className="mb-2 text-6xl" role="img" aria-label={mood.label}>{mood.emoji}</div>}
          <DialogTitle className="break-words text-2xl font-black uppercase italic leading-tight">{player.playerName}</DialogTitle>
          <DialogDescription>{player.teamCode} · {player.position} · Matchweek {matchweek}</DialogDescription>
        </DialogHeader>
        {mood && (
          <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/40 px-4 py-2" aria-label="Fan sentiment">
            <h3 className="font-bold">{mood.label}</h3>
            <a href={player.evidenceUrl} className="inline-flex min-h-11 items-center text-sm underline">View matchweek evidence</a>
          </section>
        )}
        <WeeklyBallot club={player.teamCode} name={player.playerName} week={matchweek} />
        {player.discussions?.map(thread => (
          <section key={thread.url} className="rounded-xl border bg-muted/40 p-4 text-sm">
            <h3 className="font-semibold">Match discussion · {thread.home} v {thread.away}</h3>
            <p className="mt-2">{thread.summary}</p>
            <a className="inline-flex min-h-11 items-center underline" href={thread.url} target="_blank" rel="noopener noreferrer">Read on {thread.source}</a>
          </section>
        ))}
        <section className="space-y-2" aria-label="Club results">
          <h3 className="text-sm font-semibold">Club {results.length === 1 ? 'result' : 'results'}</h3>
          {results.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {results.map((result, index) => <li key={index} className="rounded-lg border px-2.5 py-1.5 text-sm tabular-nums">{result}</li>)}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Club result unavailable for this matchweek.</p>}
        </section>
        {!mood && <p className="text-xs text-muted-foreground">This player has no verified fan rating for Matchweek {matchweek}.</p>}
        {onShare && <Button variant="outline" className="min-h-11 w-full sm:w-fit" onClick={() => {
          sharing.current = true
          onShare()
        }}>
          <Share2 aria-hidden="true" className="size-4" /> Share this XI
        </Button>}
      </DialogContent>
    </Dialog>
  )
}
