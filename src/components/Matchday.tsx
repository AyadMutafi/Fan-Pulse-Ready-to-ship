'use client'

import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Check, CalendarDays, ChevronDown, Trophy, ChartColumn, X } from 'lucide-react'
import { fanMood } from '@/lib/fan-mood'
import ClubLogo from '@/components/common/ClubLogo'
import Link from 'next/link'
import watchlist from '@/lib/epl-watchlist-mw14.json'
import { publishedEplWeeks, seasonLeaders } from '@/lib/epl-weekly-editions'
import { playerMood, playerMoods } from '@/lib/totw-view'
import { FanCardButton } from '@/components/common/FanCardButton'
import { FanTalkPanel } from '@/components/FanTalkPanel'
import { Dialog, DialogTitle, DialogDescription, DialogContent, DialogClose } from '@/components/ui/dialog'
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
      <button onClick={retry} className="underline font-bold min-h-11 min-w-11">
        Retry
      </button>
    </p>
  )
}

const compactNames: Record<string, string> = {
  MCI: 'Man City',
  MUN: 'Man United',
  TOT: 'Spurs',
  WHU: 'West Ham',
  NEW: 'Newcastle',
  NFO: 'Nottm Forest',
}

function ClubBallot() {
  const [expanded, setExpanded] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const [selected, select] = useState<EPLClubInfo>()
  const [open, setOpen] = useState(false)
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
      setOpen(false)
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
    <section aria-labelledby="club-vote" className="@container">
      <div className="flex items-center justify-between gap-3">
        <h2 id="club-vote" className="text-balance text-xl sm:text-2xl font-extrabold tracking-tight">
          How do you feel about your club?
        </h2>
        {EPL_CLUBS.length > 6 && (
          <button
            className="flex items-center gap-1 min-h-11 shrink-0 text-sm font-semibold text-emerald-800 dark:text-emerald-300 hover:underline"
            aria-controls="club-grid"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? 'Show less' : 'All clubs'}{' '}
            <ChevronDown aria-hidden className={expanded ? 'size-4 rotate-180' : 'size-4'} />
          </button>
        )}
      </div>
      <p className="text-sm text-muted-foreground mt-1 sm:mt-0">
        Pick a club. Scores average all saved votes.
      </p>
      {ballot.isError && <Retry retry={() => ballot.refetch()} label="Club totals" />}
      <div
        id="club-grid"
        className="grid grid-cols-2 @[17rem]:grid-cols-3 @[42rem]:grid-cols-6 gap-2 sm:gap-3 mt-3"
      >
        {EPL_CLUBS.slice(0, expanded ? EPL_CLUBS.length : 6).map((club) => {
          const vote = ballot.isError ? undefined : clubVote(ballot.data, club.code)
          const mine =
            confirmed?.club.code === club.code || ballot.data?.myVotes.some((v) => v.teamCode === club.code)
          return (
            <button
              key={club.code}
              aria-label={`${mine ? 'Update vote for' : 'Vote for'} ${club.name}`}
              disabled={!session || saving}
              onClick={(event) => {
                opener.current = event.currentTarget
                setError('')
                select(club)
                setOpen(true)
              }}
              aria-describedby={`total-${club.code}`}
              className="relative flex flex-col items-center justify-start gap-1 bg-card border rounded-2xl px-1 py-3 hover:border-emerald-600 active:bg-emerald-500/10"
            >
              {mine && (
                <Check className="absolute right-2 top-2 size-4 text-emerald-700 dark:text-emerald-300" />
              )}
              <span className="inline-grid place-items-center size-11 rounded-full dark:bg-white">
                <ClubLogo code={club.code} name={club.name} size={36} />
              </span>
              <span className="font-bold text-sm leading-tight [overflow-wrap:anywhere]">
                {compactNames[club.code] ?? club.name}
              </span>
              <span
                id={`total-${club.code}`}
                className={`mt-auto text-xs tabular-nums ${vote ? 'text-foreground' : 'text-emerald-800 dark:text-emerald-300 font-semibold'}`}
              >
                {vote
                  ? `${vote.score}/100 · ${vote.count} ${vote.count === 1 ? 'vote' : 'votes'}`
                  : mine
                    ? 'Change vote'
                    : 'Vote'}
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
          <FanCardButton
            className="min-h-11 !bg-emerald-800"
            teamCode={confirmed.club.code}
            score={confirmed.score}
          />
        </div>
      )}
      <Dialog
        open={open}
        onOpenChange={(open) => {
          if (!open && !saving) setOpen(false)
        }}
      >
        <DialogContent
          showCloseButton={false}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            opener.current?.focus({ preventScroll: true })
          }}
          className="@container grid-cols-1 rounded-2xl p-3 sm:p-4 sm:max-w-sm max-h-[90dvh] overflow-y-auto gap-3"
        >
          <div className="flex items-center gap-3">
            {selected && (
              <span className="hidden @[16rem]:inline-grid place-items-center size-11 rounded-full dark:bg-white shrink-0">
                <ClubLogo code={selected.code} name={selected.name} size={34} />
              </span>
            )}
            <DialogTitle className="min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">
              {selected?.name}
            </DialogTitle>
            <DialogClose
              aria-label="Close"
              disabled={saving}
              className="grid place-items-center size-11 shrink-0 rounded-full hover:bg-accent"
            >
              <X className="size-5" />
            </DialogClose>
          </div>
          <DialogDescription>
            Choose a score out of 100. Voting again replaces your vote for this club on this browser.
          </DialogDescription>
          <div className="divide-y rounded-xl border">
            {MOODS.map((m) => {
              const current =
                selected &&
                (selected.code === confirmed?.club.code
                  ? confirmed.score
                  : ballot.data?.myVotes.find((v) => v.teamCode === selected.code)?.score)
              return (
                <button
                  key={m.score}
                  disabled={saving}
                  aria-pressed={current === m.score}
                  onClick={() => selected && submit(selected, m.score)}
                  className="flex items-center w-full gap-2 min-h-14 px-2 sm:px-4 py-2 text-sm font-semibold hover:bg-muted active:bg-accent aria-pressed:bg-emerald-500/10 disabled:opacity-60"
                >
                  <span className="text-2xl" aria-hidden>
                    {m.emoji}
                  </span>
                  {m.label}
                  {current === m.score && (
                    <Check aria-hidden className="size-4 text-emerald-700 dark:text-emerald-300" />
                  )}
                  <span className="ml-auto tabular-nums text-muted-foreground">{m.score}</span>
                </button>
              )
            })}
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

const MOODS = [95, 75, 50, 25, 5].map((score) => fanMood(score)!)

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
    <section
      aria-label="Premier League fixtures"
      className="@container relative isolate overflow-hidden rounded-2xl bg-[#073a32] px-4 py-4 sm:px-7 sm:py-5 text-white"
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 w-full h-full -z-10 text-emerald-200/10"
        viewBox="0 0 420 220"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        stroke="currentColor"
      >
        <path
          fill="currentColor"
          opacity=".35"
          stroke="none"
          d="M0 0h42v220H0zm84 0h42v220H84zm84 0h42v220h-42zm84 0h42v220h-42zm84 0h42v220h-42z"
        />
        <path d="M210 0v220M0 40h60v140H0M0 79h21v62H0M420 40h-60v140h60M420 79h-21v62h21M60 86a30 30 0 0 1 0 48M360 86a30 30 0 0 0 0 48" />
        <circle cx="210" cy="110" r="42" />
      </svg>
      <div className="flex items-center justify-between gap-2 text-xs font-semibold flex-wrap">
        <span className="flex items-center gap-2 text-emerald-200 uppercase tracking-widest">
          <CalendarDays className="size-4 shrink-0" /> Premier League
        </span>
        {!fixtures.isError && next?.matchweek && next.matchweek > 0 ? (
          <span>Matchweek {next.matchweek}</span>
        ) : null}
      </div>
      {fixtures.isError ? (
        <Retry label="Fixtures" retry={() => fixtures.refetch()} />
      ) : !next ? (
        <div className="py-5 min-h-28" role="status">
          <p className="text-xl font-bold">
            {fixtures.isPending ? 'Checking fixtures…' : 'Awaiting confirmed fixtures'}
          </p>
          {!fixtures.isPending && (
            <p className="mt-1 text-sm text-emerald-100">Club voting is open between matches.</p>
          )}
        </div>
      ) : (
        <>
          <div className="grid @[19rem]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 pt-5 pb-3 max-w-2xl mx-auto">
            {[
              { name: next.homeTeamName, code: next.homeTeamCode },
              { name: next.awayTeamName, code: next.awayTeamCode },
            ].map((team, i) => (
              <div
                key={team.code}
                className={`flex @[19rem]:flex-col items-center gap-2 ${i ? '@[19rem]:col-start-3 @[19rem]:row-start-1' : ''}`}
              >
                <span aria-hidden className="bg-white p-2 rounded-full inline-flex shrink-0">
                  <ClubLogo code={team.code} name={team.name} size={48} />
                </span>
                <span className="@[19rem]:text-center font-bold text-sm leading-tight sm:text-xl [overflow-wrap:anywhere]">
                  {team.name}
                </span>
              </div>
            ))}
            <div className="@[19rem]:col-start-2 row-start-1 text-center pt-1">
              <h2 className="text-xs text-emerald-100 font-medium">Next kick-off</h2>
              <time
                dateTime={next.kickoffAt}
                className="block text-3xl sm:text-4xl font-bold tracking-tight tabular-nums"
              >
                {new Date(next.kickoffAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
              </time>
              <span className="text-xs text-emerald-100">Local time</span>
            </div>
          </div>
          <p className="text-center font-medium text-sm text-emerald-100">
            <time dateTime={next.kickoffAt}>
              {new Date(next.kickoffAt).toLocaleDateString('en-GB', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </time>
          </p>
          {rest.length > 0 && (
            <details className="border-t border-white/20 mt-4 text-sm">
              <summary className="cursor-pointer min-h-11 py-3 text-emerald-100">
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
        <div className="grid gap-3 items-start sm:[&:has(>article:nth-child(2))]:grid-cols-2 lg:[&:has(>article:nth-child(3))]:grid-cols-3">
          {results.data.map((m) => (
            <article key={m.id} className="bg-card rounded-2xl border p-4">
              <time dateTime={m.matchDate} className="text-xs text-slate-600 dark:text-slate-300">
                {date(m.matchDate)}
              </time>
              <div className="mt-2 grid grid-cols-[1fr_auto_1fr] gap-2 items-center text-center text-sm font-medium">
                <span className="flex flex-col items-center gap-1">
                  <ClubLogo code={m.homeTeam.code} name={m.homeTeam.name} size={28} />
                  {m.homeTeam.name}
                </span>
                <strong className="text-xl tabular-nums">{scoreline(m.homeScore, m.awayScore)}</strong>
                <span className="flex flex-col items-center gap-1">
                  <ClubLogo code={m.awayTeam.code} name={m.awayTeam.name} size={28} />
                  {m.awayTeam.name}
                </span>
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

const leaders = seasonLeaders(publishedEplWeeks)

const sampleMoods = [
  { key: 'positive', emoji: '😊', label: 'Mostly positive' },
  { key: 'critical', emoji: '😟', label: 'Mostly critical' },
]

function sampleMood(player: typeof watchlist[number]) {
  const posts = player.fixtures.flatMap(fixture => fixture.reactions)
  if (!posts.length) return { emoji: '⏳', label: 'Awaiting enough fan reactions' }
  return sampleMoods.find(mood =>
    posts.filter(post => post.label === mood.key).length > posts.length / 2
  ) ?? { emoji: '😐', label: 'Mixed reactions' }
}

const rows = leaders.length
  ? leaders.map(({ rank, player, fanSentiment }) => ({
      number: rank, name: player.name, href: player.evidenceUrl, mood: playerMood(fanSentiment),
    }))
  : [...watchlist].sort((a, b) => a.name.localeCompare(b.name)).map((player, index) => ({
      number: index + 1, name: player.name, href: `/epl/watchlist/mw14#${player.slug}`, mood: sampleMood(player),
    }))

export default function Matchday() {
  return (
    <>
      <h1 className="sr-only">Matchday</h1>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(17rem,1fr)]">
        <Fixtures />
        <aside aria-labelledby="watchlist-heading" className="min-w-0 self-start rounded-2xl border bg-card p-5">
          <p className="text-xs font-semibold text-muted-foreground">Premier League · 2026/27</p>
          <h2 id="watchlist-heading" className="mt-1 text-xl font-extrabold">Fans’ Choice · EPL Top 5</h2>
          <table className="my-3 w-full text-left text-sm">
            <caption className="sr-only">{leaders.length ? 'Season standings' : 'Alphabetical watchlist with sample reactions'}</caption>
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="w-8 py-2">{leaders.length ? 'Pos' : '#'}</th>
                <th scope="col">{leaders.length ? 'Player' : 'Player · A–Z'}</th>
                <th scope="col" className="text-right">{leaders.length ? 'Fan mood' : 'Sample mood'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ number, name, href, mood }) => (
                <tr key={href} className="border-t">
                  <td className="font-bold tabular-nums text-muted-foreground">{number}</td>
                  <th scope="row" className="font-semibold">
                    <Link className="inline-flex min-h-11 items-center hover:underline" href={href}>{name}</Link>
                  </th>
                  <td className="text-right text-xl">
                    {mood && <span role="img" aria-label={mood.label} title={mood.label}>{mood.emoji}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <details className="border-t py-2 text-sm">
            <summary className="cursor-pointer font-semibold">How to read the ratings</summary>
            {!leaders.length && (
              <p className="my-2">Awaiting enough fan reactions for season rankings. Numbers show alphabetical order. Tap a player to read the archived posts. 😊 or 😟 means a majority were positive or critical. 😐 means mixed reactions.</p>
            )}
            <p className="my-2">Season positions add up each assessed week from Matchweek 1, weighted 70% fan sentiment and 30% independent match rating. Equal totals share rank.</p>
            {leaders.length > 0 && (
              <>
                <p className="my-2">Emojis show average fan sentiment across assessed weeks through Matchweek {Math.max(...publishedEplWeeks.map(week => week.matchweek))}.</p>
                <ul>{playerMoods.map(mood => <li key={mood.label}><span aria-hidden="true">{mood.emoji}</span> {mood.label}</li>)}</ul>
              </>
            )}
          </details>
          <Link href="/epl/standings/evidence" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline">
            See matchweek evidence for all pilot players <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </aside>
      </div>
      <ClubBallot />
      <nav
        aria-label="Explore"
        className="grid grid-cols-[repeat(auto-fit,minmax(min(8.5rem,100%),1fr))] gap-3"
      >
        <a
          className="rounded-2xl flex items-center gap-2 bg-card p-3 sm:p-4 border text-sm font-semibold hover:border-emerald-600"
          href="#totw"
        >
          <Trophy className="size-5 shrink-0 text-emerald-700 dark:text-emerald-300" />
          Team of the Week <ArrowUpRight className="size-4 shrink-0 ml-auto" />
        </a>
        <a
          className="rounded-2xl flex items-center gap-2 bg-card p-3 sm:p-4 border text-sm font-semibold hover:border-emerald-600"
          href="#fpl"
        >
          <ChartColumn className="size-5 shrink-0 text-emerald-700 dark:text-emerald-300" />
          Fantasy <ArrowUpRight className="size-4 shrink-0 ml-auto" />
        </a>
      </nav>
      <Results />
    </>
  )
}
