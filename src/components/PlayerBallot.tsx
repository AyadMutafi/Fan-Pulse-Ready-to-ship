'use client'

import { LiveCount } from './LiveNumbers'
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { playerMoods } from '@/lib/fan-rating'
import { weeklyPlayer, type WeeklyTarget } from '@/lib/weekly-ballot'
import type { Ballot, Choice } from '@/lib/player-ballot'

type Props = { fixture: number; home: string; away: string }

type SummaryPlayer = {
  id: number
  ballots: number
  distribution: Record<string, number> | null
}

type BallotSummary = {
  fixture: number
  provisional?: boolean
  open: boolean
  players: SummaryPlayer[]
}

const MIN_DISTRIBUTION_VOTES = 20

export function PlayerBallot({ fixture, home, away }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="mt-3 min-h-11 w-full rounded-xl bg-emerald-800 text-sm font-bold text-white hover:bg-emerald-900">
        Rate the players<span className="sr-only"> · {home} v {away}</span>
      </DialogTrigger>
      <DialogContent mobileSheet className="grid-cols-1">
        <DialogTitle className="pr-10 text-xl font-bold">Rate the players</DialogTitle>
        <DialogDescription>{home} v {away} · Your vote is about this match only. One vote per player in this browser. You can change it while voting is open.</DialogDescription>
        {open && <BallotForm fixture={fixture} home={home} away={away} />}
      </DialogContent>
    </Dialog>
  )
}

type Recent = {
  fixtureId: number
  league: string
  status: string
  group: string
  homeTeam: { code: string }
  awayTeam: { code: string }
}

// Resolve the match first. A club may have played twice in a single week.
export function WeeklyBallot(target: WeeklyTarget) {
  const query = useQuery<Recent[]>({
    queryKey: ['weekly-ballot-fixtures'], staleTime: 60_000, retry: false,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/recent-matches?limit=30', {
        signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
      })
      if (!response.ok) throw Error('No fixtures')
      const data = await response.json()
      if (!Array.isArray(data.matches)) throw Error('No results')
      return data.matches
    },
  })
  const fixtures = query.data?.filter(m => m.league === 'EPL' && m.status === 'completed' &&
    m.group === 'Matchweek ' + target.week && Number.isSafeInteger(m.fixtureId) && m.fixtureId > 0 &&
    [m.homeTeam.code, m.awayTeam.code].includes(target.club)) ?? []
  if (query.isError || !fixtures.length) return null
  return (
    <section className="space-y-2 rounded-xl border p-3">
      <h3 className="font-bold">Your match reaction</h3>
      {fixtures.map(m => (
        <div key={m.fixtureId}>
          <p className="text-sm">{m.homeTeam.code} v {m.awayTeam.code}</p>
          <BallotForm fixture={m.fixtureId} home={m.homeTeam.code} away={m.awayTeam.code} target={target} />
        </div>
      ))}
    </section>
  )
}

function BallotResults({
  summary,
  playerName,
  mine,
}: {
  summary: SummaryPlayer
  playerName: string
  mine?: Choice | null
}) {
  const total = summary.ballots
  const dist = summary.distribution
  const ranked = dist
    ? Object.entries(dist)
        .filter(([, count]) => count > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
    : []

  return (
    <section aria-label={`Community results for ${playerName}`} className="rounded-xl border bg-muted/40 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-bold uppercase tracking-wide text-muted-foreground">Community pulse</span>
        <span className="tabular-nums font-semibold">
          <LiveCount value={total}/> {total === 1 ? 'vote' : 'votes'}
        </span>
      </div>
      {dist && ranked.length > 0 ? (
        <ul className="space-y-1.5">
          {ranked.map(([label, count]) => {
            const pct = Math.round((count / total) * 100)
            const emoji = playerMoods.find((m) => m.label === label)?.emoji ?? '•'
            const isMine = mine === label
            return (
              <li key={label} className="space-y-0.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-medium truncate">
                    <span aria-hidden="true">{emoji}</span>
                    <span>{label}</span>
                    {isMine && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                        You
                      </span>
                    )}
                  </span>
                  <span className="tabular-nums font-semibold shrink-0"><LiveCount value={pct}/>%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-background">
                  <div
                    className={isMine ? 'h-full rounded-full bg-emerald-600' : 'h-full rounded-full bg-muted-foreground/45'}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="space-y-1.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-background" aria-hidden="true">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${Math.min(100, Math.round((total / MIN_DISTRIBUTION_VOTES) * 100))}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {total === 0
              ? 'Be the first to rate this player. Community breakdown unlocks at 20 votes.'
              : <><LiveCount value={total}/> of {MIN_DISTRIBUTION_VOTES} votes needed to reveal the community split.</>}
          </p>
        </div>
      )}
    </section>
  )
}

function BallotForm({ fixture, home, away, target }: Props & { target?: WeeklyTarget }) {
  const [search,filter]=useState('')
  const [choice, select] = useState(0)
  const [pending, setPending] = useState<Choice | null>(null)
  const [message, report] = useState('')
  const client = useQueryClient()
  const query = useQuery<Ballot & { week: number }>({
    queryKey: ['player-ballot', fixture], staleTime: 0, retry: false,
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
  const summaryQuery = useQuery<BallotSummary>({
    queryKey: ['player-ballot-summary', fixture],
    enabled: !!query.data,
    staleTime: 15_000,
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/player-votes?fixture=${fixture}&summary=1`, {
        cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      })
      if (!response.ok) throw Error('Summary unavailable')
      const data = await response.json()
      if (data.fixture !== fixture || !Array.isArray(data.players)) throw Error('Summary mismatch')
      return data
    },
  })
  const ballot = query.data
  const selected = target && ballot ? weeklyPlayer(ballot, target) : ballot?.players.find(p => p.id === choice)
  const player = selected?.id ?? 0
  const mine = selected?.mine
  const playerSummary = summaryQuery.data?.players.find(p => p.id === player)
  async function vote(mood: Choice) {
    if (!selected || pending || !ballot?.open || (target && ballot.week !== target.week)) return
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
      await summaryQuery.refetch()
    } catch {
      report('Couldn’t confirm your vote. Check that cookies are enabled and try again.')
    } finally {
      setPending(null)
    }
  }
  return (
    <>
      {ballot?.provisional && (
        <p className="inline-flex w-fit items-center rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-900 dark:text-amber-300">
          {ballot.open ? 'Voting open' : 'Fan votes recorded'}
        </p>
      )}
        {query.isError ? <button className="min-h-11 text-sm underline" onClick={() => query.refetch()}>Lineups unavailable · Retry</button>
          : !ballot ? <p role="status">Checking who played…</p>
          : target && !selected ? <p>Player appearance could not be confirmed.</p>
          : !ballot.open ? (
            <>
              <p>Voting has closed for this match.</p>
              {selected && playerSummary && (
                <BallotResults summary={playerSummary} playerName={selected.name} mine={mine} />
              )}
            </>
          ) : (
          <>
            {!target && <div>
              <input type="search" disabled={!!pending} aria-label="Find a player" placeholder="Find a player or club" className="w-full rounded-xl border bg-background px-3 py-2" value={search} onChange={e=>filter(e.target.value)}/>
              <div className="mt-2 flex gap-2 overflow-x-auto pb-2">
              {ballot.players.filter(p=>(p.name+' '+p.club).toLowerCase().includes(search.trim().toLowerCase())).map(p=>
                <button key={p.id} disabled={!!pending} aria-pressed={choice===p.id} className="shrink-0 rounded-xl border p-2 text-left text-xs aria-pressed:border-emerald-600 aria-pressed:bg-emerald-500/10" onClick={()=>{select(p.id);report('')}}>
                  <strong className="block">{p.name}</strong>{p.club} · {p.minutes} min {p.mine?'· Voted':''}
                </button>)}
              </div>
            </div>}
            {!target && <label className="grid min-w-0 gap-2 text-sm font-semibold">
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
            </label>}
            <fieldset disabled={!selected || !!pending} className="grid min-w-0 grid-cols-5 gap-1">
              <legend className="mb-2 text-sm">{selected ? 'Rate '+selected.name : 'Pick a player to rate'}</legend>
              {playerMoods.map(({label,emoji}) => (
                <button key={label} type="button" aria-pressed={mine === label} onClick={() => vote(label)}
                  title={label} className="relative flex min-h-12 items-center justify-center rounded-xl border text-sm font-semibold hover:bg-muted aria-pressed:border-emerald-600 aria-pressed:bg-emerald-500/10 disabled:opacity-60">
                  <span role="img" aria-label={label} className="text-[clamp(1.5rem,7vw,2rem)] leading-none">{emoji}</span>
                  {mine === label && <Check aria-hidden className="absolute -right-1 -top-1 size-4 rounded-full bg-background" />}
                </button>
              ))}
            </fieldset>
            <p role="status" className="min-h-5 text-sm">{pending ? 'Saving…' : message ||
              (mine ? 'Your vote · ' + mine : ballot.closesAt ? 'Voting closes ' + new Date(ballot.closesAt).toLocaleString() : 'Voting open')}</p>
            {selected && playerSummary && (
              <BallotResults summary={playerSummary} playerName={selected.name} mine={mine} />
            )}
            <p className="text-xs text-muted-foreground">FanPulse community ballot · We count votes separately from social posts. Individual votes stay private.</p>
          </>
        )}
    </>
  )
}
