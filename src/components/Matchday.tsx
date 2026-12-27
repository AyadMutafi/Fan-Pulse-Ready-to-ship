'use client'

import { Fragment, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Check, CalendarDays, ChevronDown, Trophy, ChartColumn, X } from 'lucide-react'
import { ratingLevel, ratingRule, ratingLevels } from '@/lib/player-evaluation'
import { pilotWeeks } from '@/lib/pilot-assessments'
import { fanMood } from '@/lib/fan-mood'
import ClubLogo from '@/components/common/ClubLogo'
import watchlist from '@/lib/epl-watchlist-mw14.json'
import { publishedEplWeeks, seasonLeaders } from '@/lib/epl-weekly-editions'
import { FanCardButton } from '@/components/common/FanCardButton'
import { PlayerBallot } from './PlayerBallot'
import { FanTalkPanel } from '@/components/FanTalkPanel'
import { Dialog, DialogTrigger, DialogTitle, DialogDescription, DialogContent, DialogClose } from '@/components/ui/dialog'
import { EPL_CLUBS, type EPLClubInfo } from '@/lib/epl-clubs'
import { castVote, reactionReasons, revealedVote, type ReactionReason, completed, scoreline, upcoming, type Votes } from '@/lib/matchday'
import { FansVsPerformance } from './FansVsPerformance'
import { LeagueStandings } from './LeagueStandings'
import { WeeklyRanks, useWeekRanks } from './WeeklyRanks'
import { MatchdaySponsor } from './MatchdaySponsor'
import type { LeagueTable } from '@/lib/epl-table'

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

function useClubBallot() {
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

  return { session, ballot }
}

function ClubBallot() {
  const [expanded, setExpanded] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const [selected, select] = useState<EPLClubInfo>()
  const [open, setOpen] = useState(false)
  const [confirmed, confirm] = useState<{ club: EPLClubInfo; score: number; reason: ReactionReason | null }>()
  const [choice, choose] = useState<number>()
  const [reason, setReason] = useState<ReactionReason | null>(null)
  const [revealed, reveal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { session, ballot } = useClubBallot()
  const result = selected && !ballot.isError && !saving ? revealedVote(ballot.data, selected.code) : undefined
  const ownMood = choice === undefined ? null : fanMood(choice)
  async function submit(club: EPLClubInfo, score: number) {
    if (!session || saving) return
    setSaving(true)
    setError('')
    try {
      await castVote(session, club.code, score, reason)
      confirm({ club, score, reason })
      reveal(true)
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
          Rate your club
        </h2>
        {EPL_CLUBS.length > 6 && (
          <button
            className="flex items-center gap-1 min-h-11 shrink-0 text-sm font-semibold text-emerald-800 dark:text-emerald-300 hover:underline"
            aria-controls="club-grid"
            aria-label={expanded ? 'Show clubs in one row' : 'Show all clubs in a grid'}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? 'One row' : 'All clubs'}{' '}
            <ChevronDown aria-hidden className={expanded ? 'size-4 rotate-180' : 'size-4'} />
          </button>
        )}
      </div>
      <p className="text-sm text-muted-foreground mt-1 sm:mt-0">
        Pick a club. Vote to see how other fans feel.
      </p>
      {ballot.isError && <Retry retry={() => ballot.refetch()} label="Club totals" />}
      <div
        id="club-grid"
        className={expanded
          ? 'mt-3 grid grid-cols-2 gap-2 @[21rem]:grid-cols-3 @[32rem]:grid-cols-4'
          : 'mt-3 flex snap-x snap-proximity gap-2 overflow-x-auto pb-2'}
      >
        {EPL_CLUBS.map((club) => {
          const vote = ballot.isError ? undefined : revealedVote(ballot.data, club.code)
          const mine =
            confirmed?.club.code === club.code || ballot.data?.myVotes.some((v) => v.teamCode === club.code)
          return (
            <button
              key={club.code}
              disabled={!session || saving}
              onClick={(event) => {
                opener.current = event.currentTarget
                setError('')
                const previous = ballot.data?.myVotes.find(v => v.teamCode === club.code)
                const last = confirmed?.club.code === club.code ? confirmed : undefined
                const saved = ballot.isError ? last ?? previous : previous ?? last
                choose(saved?.score)
                setReason(saved?.reason ?? null)
                reveal(Boolean(saved))
                select(club)
                setOpen(true)
              }}
              title={`${mine ? 'Update vote for' : 'Vote for'} ${club.name}`}
              className="relative flex min-w-0 shrink-0 basis-[30%] max-w-28 snap-start flex-col items-center justify-start gap-1 rounded-2xl border bg-card px-1 py-3 hover:border-emerald-600 focus-visible:outline-offset-[-3px] motion-safe:transition-transform motion-safe:active:scale-95"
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
                className={`mt-auto text-xs tabular-nums [overflow-wrap:anywhere] ${vote ? 'text-foreground' : 'text-emerald-800 dark:text-emerald-300 font-semibold'}`}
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
            Vote saved · {confirmed.club.name} · {fanMood(confirmed.score)?.label}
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
            {revealed ? 'Your latest vote counts once for this club.' : 'How do you feel about this club? You can change your vote later.'}
          </DialogDescription>
          {revealed ? (
            <div aria-live="polite" className="space-y-3">
              <div className="rounded-xl bg-emerald-500/10 p-3 text-center">
                <p className="text-xs font-bold uppercase tracking-wide">Your reaction</p>
                <p className="text-xl font-bold">{ownMood?.emoji} {ownMood?.label}</p>
                {reason && <p className="text-sm">{reason}</p>}
              </div>
              {saving ? <p role="status">Vote saved. Updating totals…</p> : result?.split ? (
                result.count === 1 ? <p>You’re the first to vote. Check back for the fan split.</p> :
                <div className="space-y-2 text-sm">
                  <p className="font-semibold">{result.count} votes including yours</p>
                  {(['positive', 'mixed', 'negative'] as const).map(key => {
                    const count = result.split![key]
                    const pct = Math.round(100 * count / result.count)
                    return (
                      <div key={key}>
                        <div className="flex justify-between"><span className="capitalize">{key}</span><span>{count} · {pct}%</span></div>
                        <div aria-hidden className="mt-1 h-2 rounded-full bg-muted">
                          <div className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400" style={{width: pct + '%'}} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : <Retry retry={() => ballot.refetch()} label="Vote saved. Club totals" />}
              <button disabled={saving} onClick={() => reveal(false)} className="min-h-11 w-full rounded-xl border font-semibold">Change my vote</button>
            </div>
          ) : (
            <>
              <div role="group" aria-label="Your reaction" className="divide-y rounded-xl border">
                {MOODS.map(m => (
                  <button key={m.score} disabled={saving} aria-pressed={choice === m.score}
                    onClick={() => choose(m.score)}
                    className="flex min-h-11 w-full items-center gap-3 px-3 text-sm font-semibold hover:bg-muted aria-pressed:bg-emerald-500/10">
                    <span aria-hidden className="text-2xl">{m.emoji}</span>{m.label}
                    {choice === m.score && <Check aria-hidden className="ml-auto size-4" />}
                  </button>
                ))}
              </div>
              <fieldset disabled={saving}>
                <legend className="mb-1 text-sm font-semibold">What influenced you? (optional)</legend>
                <div className="flex flex-wrap gap-1">
                  {reactionReasons.map(item => (
                    <button key={item} aria-pressed={reason === item}
                      onClick={() => setReason(reason === item ? null : item)}
                      className="min-h-11 rounded-full border px-3 text-xs font-semibold aria-pressed:bg-emerald-700 aria-pressed:text-white">
                      {item}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Your reason is saved with your vote. Tap it again to remove it.</p>
              </fieldset>
              <button disabled={saving || choice === undefined}
                onClick={() => selected && choice !== undefined && submit(selected, choice)}
                className="min-h-12 w-full rounded-xl bg-emerald-700 font-bold text-white disabled:opacity-50">
                {saving ? 'Saving…' : 'Vote & reveal'}
              </button>
            </>
          )}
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
          <div className="grid @[15rem]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 pt-5 pb-3 max-w-2xl mx-auto">
            {[
              { name: next.homeTeamName, code: next.homeTeamCode },
              { name: next.awayTeamName, code: next.awayTeamCode },
            ].map((team, i) => (
              <div
                key={team.code}
                className={`flex @[15rem]:flex-col items-center gap-2 ${i ? '@[15rem]:col-start-3 @[15rem]:row-start-1' : ''}`}
              >
                <span aria-hidden className="bg-white p-2 rounded-full inline-flex shrink-0">
                  <ClubLogo code={team.code} name={team.name} size={48} />
                </span>
                <span className="@[15rem]:text-center font-bold text-sm leading-tight sm:text-xl [overflow-wrap:anywhere]">
                  {team.name}
                </span>
              </div>
            ))}
            <div className="@[15rem]:col-start-2 row-start-1 text-center pt-1">
              <h2 className="text-xs text-emerald-100 font-medium">Next kick-off</h2>
              <time
                dateTime={next.kickoffAt}
                className="block text-3xl sm:text-4xl font-black tracking-tight tabular-nums"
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
  const { ballot } = useClubBallot()
  const results = useQuery({
    queryKey: ['results'],
    queryFn: async ({ signal }) => {
      const data = await read('/api/recent-matches?limit=10', signal)
      if (!Array.isArray(data.matches)) throw new Error('Missing results')
      return { matches: completed(data.matches, Date.now()), standings: data.standings as LeagueTable }
    },
    refetchInterval: 300000,
  })
  return (
    <>
      <section>
        <h2 className="text-xl font-bold tracking-tight mb-3">Premier League results</h2>
        {results.data?.matches[0]?.savedOnly && (
          <p className="mb-3 text-sm text-muted-foreground">Showing saved results while the latest scores are unavailable.</p>
        )}
        {results.isError ? (
          <Retry label="Results" retry={() => results.refetch()} />
        ) : !results.data?.matches.length ? (
          <p className="text-slate-600 dark:text-slate-300 text-sm">
            {results.isPending ? 'Checking results…' : 'Awaiting match results'}
          </p>
        ) : (
          <div className="grid gap-3 items-start sm:[&:has(>article:nth-child(2))]:grid-cols-2 lg:[&:has(>article:nth-child(3))]:grid-cols-3">
            {results.data.matches.map((m, index) => (
              <Fragment key={m.id}>
                <article className="bg-card rounded-2xl border p-4">
                  <time dateTime={m.matchDate} className="text-xs text-slate-600 dark:text-slate-300">
                    {m.group && m.group + ' · '}{date(m.matchDate)}
                  </time>
                  {m.provisional && <span className="ml-2 text-xs font-medium">Provisional</span>}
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
                  {m.fixtureId && (
                    <PlayerBallot fixture={m.fixtureId} home={m.homeTeam.code} away={m.awayTeam.code} />
                  )}
                  {m.preview && (
                    <blockquote className="mt-3 border-l-2 border-emerald-500 pl-3 text-sm">
                      <p className="line-clamp-3 break-words">{m.preview.excerpt}</p>
                      <a className="mt-1 block truncate text-xs font-semibold underline" href={m.preview.url} target="_blank" rel="noopener noreferrer">
                        {m.preview.author} · View post
                      </a>
                    </blockquote>
                  )}
                  {/^[A-Z]{3}$/.test(m.homeTeam.code) && /^[A-Z]{3}$/.test(m.awayTeam.code) ? (
                    <FanTalkPanel
                      teamCodes={[m.homeTeam.code, m.awayTeam.code]}
                      matchId={m.id}
                      kickoff={m.matchDate}
                    />
                  ) : null}
                </article>
                {index === 5 && <MatchdaySponsor slot="results" />}
              </Fragment>
            ))}
          </div>
        )}
      </section>
      {results.data && !results.isError && (
        <LeagueStandings table={results.data.standings} votes={ballot.isError ? undefined : ballot.data} />
      )}
    </>
  )
}

function SeasonMood({ leader }: { leader: ReturnType<typeof seasonLeaders>[number] }) {
  const { player, ratingScore, weeks } = leader
  const rating = ratingLevel(ratingScore)
  const [open, setOpen] = useState(false)
  if (!rating) return <span className="text-xs text-muted-foreground">Unrated</span>
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger aria-label={`${player.name} · ${rating.label} · View fan rating`}
        className="my-1 inline-grid size-14 place-items-center rounded-2xl border bg-muted/40 text-4xl leading-none hover:bg-muted motion-safe:transition-transform motion-safe:active:scale-95">
        {rating.emoji}
      </DialogTrigger>
      <DialogContent mobileSheet>
        <div aria-hidden="true" className="text-center text-6xl">{rating.emoji}</div>
        <DialogTitle className="text-center text-2xl font-extrabold">{player.name}</DialogTitle>
        <DialogDescription className="text-center">
          {player.clubCode} · {player.position} · EPL Top 5
        </DialogDescription>
        <p className="text-center font-bold">{rating.label} · {weeks} assessed {weeks === 1 ? 'week' : 'weeks'}</p>
        <p className="text-sm text-muted-foreground">The emoji shows the average weighted rating. {leader.fallbackWeeks} of {weeks} weeks used overall club sentiment.</p>
        <a className="inline-flex min-h-11 items-center justify-center gap-1 font-semibold underline" href={player.evidenceUrl}>
          Latest match rating <ArrowUpRight className="size-4" aria-hidden="true" />
        </a>
        {player.postsUrl && <a className="min-h-11 text-center underline" href={player.postsUrl}>Read player posts</a>}
      </DialogContent>
    </Dialog>
  )
}

export default function Matchday() {
  const { ballot } = useClubBallot()
  const weeks = pilotWeeks(ballot.data, publishedEplWeeks)
  const [board, setBoard] = useState<'week' | 'season'>('week')
  const [pickedWeek, setPickedWeek] = useState<number | null>(null)
  const leaders = seasonLeaders(weeks, 'total')
  const latest = useWeekRanks(null)
  const latestWeek = latest.data?.matchweek || null
  const selectedWeek = pickedWeek ?? latestWeek
  const selected = useWeekRanks(pickedWeek)
  const activeBoard = board
  const isLatestSelected = selectedWeek === latestWeek
  const isProvisionalWeek = selected.data?.provisional
  const pilotWeekNumbers = new Set(weeks.map(w => w.matchweek))
  const pilotMaxWeek = weeks.length ? Math.max(...weeks.map(week => week.matchweek)) : 14
  const availableWeeks = latestWeek
    ? Array.from({ length: latestWeek }, (_, idx) => latestWeek - idx)
    : []

  return (
    <>
      <h1 className="sr-only">Matchday</h1>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(17rem,1fr)]">
        <div className="min-w-0 space-y-4">
          <Fixtures />
          <ClubBallot />
        </div>
        <aside aria-labelledby="watchlist-heading" className="min-w-0 self-start rounded-2xl border bg-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-muted-foreground">Premier League · 2026/27</p>
            {activeBoard === 'week' && isProvisionalWeek && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-300">
                Provisional
              </span>
            )}
            {activeBoard === 'season' && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                Through MW {pilotMaxWeek}
              </span>
            )}
          </div>
          <h2 id="watchlist-heading" className="mt-1 text-2xl font-black tracking-tight">
            Fans’ Choice <span className="text-emerald-700 dark:text-emerald-300">Top 5</span>
          </h2>
            <div role="group" aria-label="Choose Top 5 board" className="mt-3 grid grid-cols-2 rounded-xl bg-muted p-1 text-xs font-semibold">
              <button
                aria-pressed={activeBoard === 'week'}
                onClick={() => setBoard('week')}
                className="min-h-11 rounded-lg aria-pressed:bg-emerald-700 aria-pressed:text-white"
              >
                {selectedWeek !== null
                  ? `MW ${selectedWeek}${isLatestSelected && isProvisionalWeek ? ' (Live)' : ''}`
                  : 'Current week'}
              </button>
              <button
                aria-pressed={activeBoard === 'season'}
                onClick={() => setBoard('season')}
                className="min-h-11 rounded-lg aria-pressed:bg-emerald-700 aria-pressed:text-white"
              >
                Season pilot
              </button>
            </div>
          {activeBoard === 'week' && availableWeeks.length > 0 && (
            <div className="relative mt-2.5 flex items-center gap-2">
              <label htmlFor="top5-matchweek" className="sr-only">
                Select matchweek
              </label>
              <select
                id="top5-matchweek"
                value={selectedWeek ?? latestWeek ?? ''}
                onChange={(e) => setPickedWeek(Number(e.target.value))}
                className="h-11 w-full appearance-none rounded-lg border bg-background pl-3 pr-9 py-0 text-sm font-semibold leading-normal hover:border-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                {availableWeeks.map((mw) => (
                  <option key={mw} value={mw}>
                    Matchweek {mw}{mw === latestWeek ? ' (Latest)' : pilotWeekNumbers.has(mw) ? ' (Archive)' : ''}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden className="pointer-events-none absolute right-3 size-4" />
            </div>
          )}
          {activeBoard === 'week' ? (
            <WeeklyRanks query={selected} />
          ) : leaders.length ? (
            <table className="my-3 w-full table-fixed text-left text-sm">
              <caption className="pb-2 text-left text-xs text-muted-foreground">
                Season total · Through MW {pilotMaxWeek} · Ranked by cumulative score. Emojis show averages.
              </caption>
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="w-8 py-2">Pos</th>
                  <th scope="col">Player</th>
                  <th scope="col" className="w-16 text-right">Rating</th>
                </tr>
              </thead>
              <tbody>
                {leaders.map(leader => {
                  const { rank, player, ratingScore } = leader
                  const rating = ratingLevel(ratingScore)
                  return (
                    <tr key={player.playerId} className="border-t">
                      <td className="text-2xl">
                        <span className="sr-only">Rank {rank}</span>
                        <span aria-hidden="true">{['🥇', '🥈', '🥉'][rank - 1] ?? rank}</span>
                      </td>
                      <th scope="row" className="py-1 pr-1 font-semibold [overflow-wrap:anywhere]">
                        {rating ? (
                          <a className="flex min-h-11 min-w-11 items-center hover:underline" href={player.evidenceUrl}>
                            <ClubLogo code={player.clubCode} size={26} />
                            <span className="ml-2">{player.name}<span className="block text-xs text-muted-foreground">{player.clubCode} · {player.position} · {leader.weeks} {leader.weeks === 1 ? 'week' : 'weeks'}</span></span>
                          </a>
                        ) : player.name}
                      </th>
                      <td className="text-right">
                        <SeasonMood leader={leader} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : (
            <div className="mt-3">
              <p className="mb-2 text-xs text-muted-foreground">Unranked · A–Z · Linked posts through MW14</p>
              <ul aria-label="Unranked players" className="divide-y">
                {[...watchlist].sort((a, b) => a.name.localeCompare(b.name)).map(player => (
                  <li key={player.slug}>
                    <details className="group">
                      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-sm font-semibold">
                        <ClubLogo code={player.clubCode} name={player.club} size={26} />
                        <span className="min-w-0">{player.name}</span>
                        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                          {player.fixtures.reduce((total, fixture) => total + fixture.reactions.length, 0)} posts
                        </span>
                        <ChevronDown aria-hidden="true" className="size-4 shrink-0 group-open:rotate-180" />
                      </summary>
                      <p className="pt-1 text-sm">{player.summary}</p>
                      <a className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline" href={`/epl/watchlist/mw14#${player.slug}`}>
                        Read posts about {player.name} <ArrowUpRight aria-hidden="true" className="size-4" />
                      </a>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {activeBoard === 'season' && <>
          <details className="border-t py-2 text-sm">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">{leaders.length ? 'How to read the ratings' : 'How players qualify for the Top 5'}</summary>
            {!leaders.length && <p className="mb-2">Open a player to read individual posts. A rating needs both a match rating and eligible sentiment.</p>}
            <p>{ratingRule} Club sentiment uses the current average of saved club votes, so fallback weeks can change. Season total adds those weeks. Emojis always show the mean. Tied players share the same position.</p>
            <ol className="mt-3 grid grid-cols-2 gap-2">{ratingLevels.map(level => (
              <li key={level.label} className="flex items-center gap-1 text-xs"><span className="text-xl">{level.emoji}</span>{level.label}</li>
            ))}</ol>
          </details>
          <a href="/epl/standings/evidence" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline">Season pilot evidence <ArrowUpRight aria-hidden="true" className="size-4" /></a>
          </>}
        </aside>
      </div>
      <FansVsPerformance />
      <Results />
      <MatchdaySponsor slot="standings" />
      <nav
        aria-label="Explore"
        className="grid grid-cols-[repeat(auto-fit,minmax(min(8.5rem,100%),1fr))] gap-3"
      >
        <a href="#totw" className="rounded-2xl flex items-center gap-2 bg-card p-3 sm:p-4 border text-sm font-semibold hover:border-emerald-600">
          <Trophy aria-hidden className="size-5 shrink-0 text-emerald-700 dark:text-emerald-300" />
          Team of the Week <ArrowUpRight aria-hidden className="size-4 shrink-0 ml-auto" />
        </a>
        <a
          className="rounded-2xl flex items-center gap-2 bg-card p-3 sm:p-4 border text-sm font-semibold hover:border-emerald-600"
          href="#fpl"
        >
          <ChartColumn className="size-5 shrink-0 text-emerald-700 dark:text-emerald-300" />
          Fantasy <ArrowUpRight className="size-4 shrink-0 ml-auto" />
        </a>
      </nav>
      <MatchdaySponsor slot="mobile" />
    </>
  )
}
