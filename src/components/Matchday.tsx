'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Check, CalendarDays } from 'lucide-react'
import ClubLogo from '@/components/common/ClubLogo'
import { FanCardButton } from '@/components/common/FanCardButton'
import { FanTalkPanel } from '@/components/FanTalkPanel'
import { Dialog, DialogTitle, DialogDescription, DialogContent } from '@/components/ui/dialog'
import { EPL_CLUBS, type EPLClubInfo } from '@/lib/epl-clubs'
import { castVote, clubVote, completed, scoreline, upcoming, type Votes } from '@/lib/matchday'

async function read(url: string, signal: AbortSignal) {
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error('Service unavailable')
  const data = await response.json()
  if (!data || data.error) throw new Error('Data unavailable')
  return data
}

function Retry({ retry, label }: { retry: () => void; label: string }) {
  return (
    <p role="status" className="text-sm">
      {label} temporarily unavailable.{' '}
      <button onClick={retry} className="underline font-bold py-2">
        Retry
      </button>
    </p>
  )
}

function ClubBallot() {
  const [selected, select] = useState<EPLClubInfo>()
  const [confirmed, confirm] = useState<{ club: EPLClubInfo; score: number }>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { data: session } = useQuery({
    queryKey: ['vote-session'],
    staleTime: Infinity,
    queryFn: () => {
      // This query runs only after hydration. Keep a tab-local ID if storage is blocked.
      const id =
        typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
              n.toString(16).padStart(2, '0'),
            ).join('')
      try {
        const saved = localStorage.getItem('fan_session_id')
        if (saved) return saved
        localStorage.setItem('fan_session_id', id)
      } catch {
        /* Storage is optional. */
      }
      return id
    },
  })
  const ballot = useQuery<Votes>({
    queryKey: ['club-votes', session],
    enabled: !!session,
    queryFn: async ({ signal }) => {
      const data = await read(`/api/fan-vote?session=${encodeURIComponent(session ?? '')}`, signal)
      if (!Array.isArray(data.votes) || !Array.isArray(data.myVotes)) throw new Error('Missing votes')
      return data
    },
  })

  async function submit(club: EPLClubInfo, score: number) {
    if (!session || saving) return
    setSaving(true)
    setError('')
    try {
      await castVote(session, club.code, score)
      confirm({ club, score })
      select(undefined)
      // Read back the stored aggregate. Never average rounded averages in the UI.
      await ballot.refetch()
    } catch (err) {
      setError(
        err instanceof Error && err.message.startsWith('Too many votes')
          ? err.message
          : 'We couldn’t confirm your vote. Please try again.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="club-vote">
      <h2 id="club-vote" className="text-xl font-bold tracking-tight">
        How do you feel about your club?
      </h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
        Pick a club to vote. Each score averages all saved votes for that club.
      </p>
      {ballot.isError && <Retry retry={() => ballot.refetch()} label="Club totals" />}
      <div className="flex overflow-x-auto snap-x gap-2.5 py-3 px-1">
        {EPL_CLUBS.map((club) => {
          const vote = ballot.isError || ballot.isFetching ? undefined : clubVote(ballot.data, club.code)
          const mine =
            confirmed?.club.code === club.code || ballot.data?.myVotes.some((v) => v.teamCode === club.code)
          return (
            <button
              key={club.code}
              aria-label={`${mine ? 'Update vote for' : 'Vote for'} ${club.name}`}
              disabled={!session || saving}
              onClick={() => {
                setError('')
                select(club)
              }}
              className="relative shrink-0 snap-start w-28 bg-card border rounded-2xl py-4 flex flex-col items-center gap-1.5 hover:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              {mine && <Check className="absolute right-2 top-2 size-4 text-emerald-600" />}
              <ClubLogo code={club.code} name={club.name} size={36} />
              <span className="font-bold text-sm">{club.code}</span>
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {vote
                  ? `${vote.score}/100 · ${vote.count} ${vote.count === 1 ? 'vote' : 'votes'}`
                  : mine
                    ? 'Change vote'
                    : 'Tap to vote'}
              </span>
            </button>
          )
        })}
      </div>
      {confirmed && (
        <div
          role="status"
          className="rounded-xl flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm font-medium bg-emerald-500/10"
        >
          <span>
            Vote saved · {confirmed.club.name} · {confirmed.score}/100
          </span>
          <FanCardButton teamCode={confirmed.club.code} score={confirmed.score} />
        </div>
      )}
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open && !saving) select(undefined)
        }}
      >
        <DialogContent className="max-w-md">
          <DialogTitle>{selected?.name} · Your mood</DialogTitle>
          <DialogDescription>
            Choose your score. We save one vote per club against a browser ID on our server. Voting again
            replaces it.
          </DialogDescription>
          <div className="grid grid-cols-5 gap-1">
            {MOODS.map((m) => (
              <button
                key={m.score}
                disabled={saving}
                onClick={() => selected && submit(selected, m.score)}
                className="flex flex-col items-center gap-1 py-3 rounded-xl border hover:bg-emerald-500/10 disabled:opacity-60"
              >
                <span className="text-2xl" aria-hidden>
                  {m.emoji}
                </span>
                <span className="text-xs font-semibold">{m.label}</span>
                <span className="text-xs">{m.score}</span>
              </button>
            ))}
          </div>
          {saving && <p role="status">Saving vote…</p>}
          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}

const MOODS = [
  { emoji: '🤩', label: 'Thrilled', score: 95 },
  { emoji: '😊', label: 'Happy', score: 75 },
  { emoji: '😐', label: 'Neutral', score: 50 },
  { emoji: '😟', label: 'Worried', score: 25 },
  { emoji: '😡', label: 'Angry', score: 5 },
]

function date(iso: string, time = false) {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(time && { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }),
  })
}

function Fixtures() {
  const fixtures = useQuery({
    queryKey: ['kickoffs'],
    queryFn: async ({ signal }) => {
      const data = await read('/api/epl/upcoming?limit=8', signal)
      if (!Array.isArray(data.fixtures)) throw new Error('Missing fixtures')
      return upcoming(data.fixtures, Date.now())
    },
    refetchInterval: 60000,
  })
  const [next, ...rest] = fixtures.data ?? []
  return (
    <section className="rounded-3xl bg-gradient-to-br from-[#102b28] via-[#103c36] to-[#142035] px-5 py-6 sm:px-9 text-white">
      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
        <span className="flex items-center gap-2 text-emerald-200 uppercase tracking-widest">
          <CalendarDays className="size-4" /> Premier League
        </span>
        {!fixtures.isError && next?.matchweek && next.matchweek > 0 ? (
          <span>Matchweek {next.matchweek}</span>
        ) : null}
      </div>
      {fixtures.isError ? (
        <Retry label="Fixtures" retry={() => fixtures.refetch()} />
      ) : !next ? (
        <p className="pt-5 text-lg" role="status">
          {fixtures.isPending ? 'Checking fixtures…' : 'Awaiting confirmed fixtures'}
        </p>
      ) : (
        <>
          <h2 className="mt-5 text-center text-sm text-emerald-100">Next kick-off</h2>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 mt-3">
            {[
              { name: next.homeTeamName, code: next.homeTeamCode },
              { name: next.awayTeamName, code: next.awayTeamCode },
            ].map((team, i) => (
              <div
                key={team.code}
                className={`flex flex-col items-center gap-3 ${i ? 'col-start-3 row-start-1' : ''}`}
              >
                <span className="bg-white p-2 rounded-full shadow-md">
                  <ClubLogo code={team.code} name={team.name} size={50} />
                </span>
                <span className="text-center font-bold leading-tight sm:text-2xl">{team.name}</span>
              </div>
            ))}
            <span className="col-start-2 row-start-1 text-sm opacity-70">vs</span>
          </div>
          <p className="text-center mt-4 font-semibold text-sm">
            <time dateTime={next.kickoffAt}>{date(next.kickoffAt, true)}</time>
          </p>
          {rest.length > 0 && (
            <details className="border-t border-white/20 mt-5 pt-3 text-sm">
              <summary className="cursor-pointer py-1 text-emerald-100">
                More fixtures ({rest.length})
              </summary>
              {rest.map((f) => (
                <div className="flex flex-wrap justify-between gap-1 py-2" key={f.id}>
                  <span>
                    {f.homeTeamName} vs {f.awayTeamName}
                  </span>
                  <time className="text-emerald-100" dateTime={f.kickoffAt}>
                    {date(f.kickoffAt, true)}
                  </time>
                </div>
              ))}
            </details>
          )}
        </>
      )}
    </section>
  )
}

function Results() {
  const results = useQuery({
    queryKey: ['results'],
    queryFn: async ({ signal }) => {
      const data = await read('/api/recent-matches?limit=6', signal)
      if (!Array.isArray(data.matches)) throw new Error('Missing results')
      return completed(data.matches, Date.now())
    },
    refetchInterval: 300000,
  })
  return (
    <section>
      <h2 className="text-xl font-bold tracking-tight mb-3">Premier League results</h2>
      {results.isError ? (
        <Retry label="Results" retry={() => results.refetch()} />
      ) : !results.data?.length ? (
        <p className="text-slate-600 dark:text-slate-300 text-sm">
          {results.isPending ? 'Checking results…' : 'Awaiting match results'}
        </p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 items-start">
          {results.data.map((m) => (
            <article key={m.id} className="bg-card rounded-2xl border p-4">
              <time dateTime={m.matchDate} className="text-xs text-slate-600 dark:text-slate-300">
                {date(m.matchDate)}
              </time>
              <div className="mt-2 grid grid-cols-[1fr_auto_1fr] gap-2 items-center text-center text-sm font-medium">
                <span>{m.homeTeam.name}</span>
                <strong className="text-base tabular-nums">{scoreline(m.homeScore, m.awayScore)}</strong>
                <span>{m.awayTeam.name}</span>
              </div>
              {/^[A-Z]{3}$/.test(m.homeTeam.code) && /^[A-Z]{3}$/.test(m.awayTeam.code) ? (
                <FanTalkPanel
                  teamCodes={[m.homeTeam.code, m.awayTeam.code]}
                  matchId={m.id}
                  matchLabel={`${m.homeTeam.name} vs ${m.awayTeam.name}`}
                />
              ) : (
                <p className="text-xs mt-3">Awaiting enough fan reactions</p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

export default function Matchday() {
  return (
    <>
      <Fixtures />
      <ClubBallot />
      <nav aria-label="Explore" className="grid grid-cols-2 gap-3">
        <a
          className="rounded-xl flex items-center justify-between bg-card p-4 border text-sm font-semibold hover:border-emerald-600"
          href="#totw"
        >
          Team of the Week <ArrowUpRight className="size-4" />
        </a>
        <a
          className="rounded-xl flex items-center justify-between bg-card p-4 border text-sm font-semibold hover:border-emerald-600"
          href="#fpl"
        >
          Fantasy <ArrowUpRight className="size-4" />
        </a>
      </nav>
      <Results />
    </>
  )
}
