'use client'

import { useRef } from 'react'
import { Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { weeklyMood, TOTW_AWAITING_REACTIONS, type TOTWPlayerData } from '@/lib/totw-view'

interface Props {
  player: TOTWPlayerData
  matchweek: number
  onClose: () => void
  onReturnFocus: () => void
  onShare: () => void
}

export function TOTWPulseDialog({ player, matchweek, onClose, onReturnFocus, onShare }: Props) {
  const sharing = useRef(false)
  const mood = weeklyMood(player)
  const results = player.matchInfo ? player.matchInfo.split(' · ') : []

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent mobileSheet onCloseAutoFocus={event => {
        event.preventDefault()
        if (!sharing.current) onReturnFocus()
      }}>
        <DialogHeader className="pr-12 text-left">
          <DialogTitle className="break-words text-xl leading-tight">{player.playerName}</DialogTitle>
          <DialogDescription>{player.teamCode} · {player.position} · Matchweek {matchweek}</DialogDescription>
        </DialogHeader>
        <section className="rounded-xl border bg-muted/40 p-4" aria-label="Fan sentiment">
          <h3 className="text-xs font-semibold">Fan sentiment</h3>
          <p className="mt-1 text-base font-semibold">{mood ? <><span aria-hidden="true">{mood.emoji}</span> {mood.label}</> : TOTW_AWAITING_REACTIONS}</p>
          {mood && <a href={player.evidenceUrl} className="text-sm underline">View matchweek evidence</a>}
          {!mood && <p className="mt-1 text-sm text-muted-foreground">A fan rating needs a verified sample for this player and matchweek.</p>}
        </section>
        <section className="space-y-2" aria-label="Club results">
          <h3 className="text-sm font-semibold">Club {results.length === 1 ? 'result' : 'results'}</h3>
          {results.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {results.map((result, index) => <li key={index} className="rounded-lg border px-2.5 py-1.5 text-sm tabular-nums">{result}</li>)}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Club result unavailable for this matchweek.</p>}
        </section>
        <Button variant="outline" className="min-h-11 w-full sm:w-fit" onClick={() => {
          sharing.current = true
          onShare()
        }}>
          <Share2 aria-hidden="true" className="size-4" /> Share this XI
        </Button>
      </DialogContent>
    </Dialog>
  )
}
