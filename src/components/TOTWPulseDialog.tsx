'use client'

import { useRef } from 'react'
import { Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { WeeklyBallot } from './PlayerBallot'
import { boardMood, weeklyMood } from '@/lib/totw-view'
import { WeeklyTile } from './WeeklyTile'
import type { TOTWPlayerData } from '@/lib/totw-view'

interface Props {
  flops: boolean
  player: TOTWPlayerData
  matchweek: number
  onClose: () => void
  onReturnFocus: () => void
  onShare?: () => void
}

export function TOTWPulseDialog({ flops, player, matchweek, onClose, onReturnFocus, onShare }: Props) {
  const sharing = useRef(false)
  const mood = boardMood(player)
  const social = weeklyMood(player)
  const results = player.matchInfo ? player.matchInfo.split(' · ') : []

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose() }}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto rounded-3xl px-4 py-6 sm:max-w-md" onCloseAutoFocus={event => {
        event.preventDefault()
        if (!sharing.current) onReturnFocus()
      }}>
        <DialogHeader className="px-7 text-center sm:text-center">
          <div className="mb-3 mt-1"><WeeklyTile flops={flops} player={player} reaction={mood} /></div>
          <DialogTitle className="break-words text-2xl font-black uppercase italic leading-tight">{player.playerName}</DialogTitle>
          <DialogDescription>{player.teamCode} · {player.position} · Matchweek {matchweek}</DialogDescription>
        </DialogHeader>
        {mood && (
          <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/40 px-4 py-2" aria-label="Fan sentiment">
            <h3 className="font-bold">{mood.label}</h3>
            {social ? (
              <a href={player.evidenceUrl} className="inline-flex min-h-11 items-center text-sm underline">View matchweek evidence</a>
            ) : player.community && (
              <div className="w-full pb-2 text-sm">
                FanPulse community · {player.community.votes} of {player.community.ballots} votes
                <progress className="mt-2 block h-2 w-full accent-current" max={player.community.ballots} value={player.community.votes} aria-label={mood.label} />
              </div>
            )}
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
        {results.length > 0 && <section className="space-y-2" aria-label="Club results">
          <h3 className="text-sm font-semibold">Club {results.length === 1 ? 'result' : 'results'}</h3>

            <ul className="flex flex-wrap gap-2">
              {results.map((result, index) => <li key={index} className="rounded-lg border px-2.5 py-1.5 text-sm tabular-nums">{result}</li>)}
            </ul>
        </section>}
        {!mood && <p className="text-xs text-muted-foreground">No published fan rating for Matchweek {matchweek}.</p>}
        <div className="flex flex-wrap gap-2">
          {onShare && <Button variant="outline" className="min-h-11 flex-1" onClick={() => {
          sharing.current = true
          onShare()
        }}>
          <Share2 aria-hidden="true" className="size-4" /> Share this XI
          </Button>}
          <DialogClose className={`min-h-11 flex-1 rounded-xl font-bold text-white ${flops ? 'bg-red-700' : 'bg-emerald-800'}`}>Done</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  )
}
