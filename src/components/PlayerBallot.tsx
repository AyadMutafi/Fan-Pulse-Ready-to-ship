'use client'

import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { playerMoods } from '@/lib/fan-rating'
import type { Ballot, Choice } from '@/lib/player-ballot'

type Props = { fixture: number; home: string; away: string }

export function PlayerBallot({ fixture, home, away }: Props) {
  const [open, setOpen] = useState(false)
  const [player, select] = useState(0)
  const [pending, setPending] = useState<Choice | null>(null)
  const [message, report] = useState('')
  const client = useQueryClient()
  const query = useQuery<Ballot>({
    queryKey: ['player-ballot', fixture], enabled: open, staleTime: 0, retry: false,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/player-votes?fixture=' + fixture, {
        cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      })
      if (!response.ok) throw Error('No verified lineup')
      const data = await response.json()
      if (data.fixture !== fixture || !Array.isArray(data.players) ||
          ![home,away].every(club => data.players.some((p: {club:string}) => p.club === club))) throw Error('Fixture mismatch')
      return data
    },
  })
  const ballot = query.data
  const selected = ballot?.players.find(p => p.id === player)
  const mine = selected?.mine
  async function vote(mood: Choice) {
    if (!selected || pending) return
    setPending(mood)
    report('')
    try {
      const res = await fetch('/api/player-votes', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-FanPulse-Ballot': '1' },
        body: JSON.stringify({ fixture, player, mood }), signal: AbortSignal.timeout(12000),
      })
      if (res.status === 410) { await query.refetch(); return }
      if (res.status === 429) { report('Please wait a minute before trying again.'); return }
      if (!res.ok) throw Error('Vote unavailable')
      const data = await res.json()
      if (data.fixture !== fixture || data.player !== player || data.mood !== mood) throw Error('Vote mismatch')
      client.setQueryData<Ballot>(['player-ballot',fixture], current => current && ({
        ...current, players: current.players.map(p => p.id === player ? {...p, mine: mood} : p),
      }))
      report('Saved · ' + selected.name + ' · ' + mood)
    } catch {
      report('Couldn’t confirm your vote. Check that cookies are enabled and try again.')
    } finally {
      setPending(null)
    }
  }
  return (
    <Dialog open={open} onOpenChange={next => { setOpen(next); report(''); if (next) select(0) }}>
      <DialogTrigger className="mt-3 min-h-11 w-full rounded-xl bg-emerald-800 text-sm font-bold text-white hover:bg-emerald-900">
        Rate the players<span className="sr-only"> · {home} v {away}</span>
      </DialogTrigger>
      <DialogContent mobileSheet>
        <DialogTitle className="pr-10 text-xl font-bold">Rate the players</DialogTitle>
        <DialogDescription>{home} v {away} · {ballot?.provisional && 'Provisional result. '}Your vote is about this match only. One vote per player in this browser. You can change it while voting is open.</DialogDescription>
        {query.isError ? <button className="min-h-11 text-sm underline" onClick={() => query.refetch()}>Lineups unavailable · Retry</button>
          : !ballot ? <p role="status">Checking who played…</p>
          : !ballot.open ? <p>Voting has closed for this match.</p> : (
          <>
            <label className="grid min-w-0 gap-2 text-sm font-semibold">
              Choose a player
              <select className="min-h-11 w-full min-w-0 rounded-lg border bg-background px-2" value={selected?.id ?? 0}
                disabled={!!pending} onChange={e => { select(Number(e.target.value)); report('') }}>
                <option value={0} disabled>Select a player</option>
                {[home,away].map(club => <optgroup key={club} label={club}>
                  {ballot.players.filter(p => p.club === club).map(p => (
                    <option key={p.id} value={p.id}>{p.name} · {p.minutes} min{p.mine ? ' · Voted' : ''}</option>
                  ))}
                </optgroup>)}
              </select>
            </label>
            <fieldset disabled={!selected || !!pending} className="grid min-w-0 gap-1">
              <legend className="mb-2 text-sm">How did you feel about their performance?</legend>
              {playerMoods.map(({label,emoji}) => (
                <button key={label} type="button" aria-pressed={mine === label} onClick={() => vote(label)}
                  className="flex min-h-11 items-center gap-3 rounded-xl border px-3 text-sm font-semibold hover:bg-muted aria-pressed:border-emerald-600 aria-pressed:bg-emerald-500/10 disabled:opacity-60">
                  <span role="img" aria-label={label} className="text-2xl">{emoji}</span>
                  <span aria-hidden>{label}</span>
                  {mine === label && <Check aria-hidden className="ml-auto size-5" />}
                </button>
              ))}
            </fieldset>
            <p role="status" className="min-h-5 text-sm">{pending ? 'Saving…' : message ||
              (mine ? 'Your vote · ' + mine : 'Voting closes ' + new Date(ballot.closesAt).toLocaleString())}</p>
            <p className="text-xs text-muted-foreground">FanPulse community ballot · We count votes separately from social posts. Individual votes stay private.</p>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
