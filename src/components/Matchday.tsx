'use client'

import { Fragment, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Check, CalendarDays, ChevronDown, Trophy, ChartColumn, X } from 'lucide-react'
import { ratingLevel, ratingRule, ratingLevels } from '@/lib/player-evaluation'
import { matchRatingRowsForWeek, pilotWeeks } from '@/lib/pilot-assessments'
import { boardMood, FORMATION_ROWS, completeFanXI, type TOTWResponse } from '@/lib/totw-view'
import { fanMood } from '@/lib/fan-mood'
import ClubLogo from '@/components/common/ClubLogo'
import { eplSocialArchive as watchlist } from '@/lib/epl-social-archive'
import { publishedEplWeeks, seasonLeaders } from '@/lib/epl-weekly-editions'
import { FanCardButton } from '@/components/common/FanCardButton'
import { PlayerBallot } from './PlayerBallot'
import { FanTalkPanel } from '@/components/FanTalkPanel'
import { Dialog, DialogTrigger, DialogTitle, DialogDescription, DialogContent, DialogClose } from '@/components/ui/dialog'
import { EPL_CLUBS, type EPLClubInfo } from '@/lib/epl-clubs'
import { castVote, clubVote, completed, scoreline, upcoming, type Votes } from '@/lib/matchday'
import { FansVsPerformance } from './FansVsPerformance'
import { LeagueStandings } from './LeagueStandings'
import { MatchdaySponsor } from './MatchdaySponsor'
import { DataXiPanel } from './DataXiPanel'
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

function useWeeklyPreview() {
  return useQuery<TOTWResponse>({
    queryKey: ['matchday', 'weekly-preview'],
    queryFn: ({ signal }) => read('/api/epl/totw?latest=1&type=totw', signal),
    staleTime: 300_000,
    retry: false,
  })
}

function useWeeklyBoard(week: number | null, latestWeek: number | null) {
  return useQuery<TOTWResponse>({
    queryKey: ['matchday', 'weekly-top5', week],
    enabled: week !== null && latestWeek !== null && week !== latestWeek,
    queryFn: ({ signal }) => read(`/api/epl/totw?matchweek=${week}&type=totw`, signal),
    staleTime: 300_000,
    retry: false,
  })
}

function ClubBallot() {
  const [expanded, setExpanded] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const [selected, select] = useState<EPLClubInfo>()
  const [open, setOpen] = useState(false)
  const [confirmed, confirm] = useState<{ club: EPLClubInfo; score: number }>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { session, ballot } = useClubBallot()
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
              disabled={!session || saving}
              onClick={(event) => {
                opener.current = event.currentTarget
                setError('')
                select(club)
                setOpen(true)
              }}
              title={`${mine ? 'Update vote for' : 'Vote for'} ${club.name}`}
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

function WeeklyPreview() {
  const { data } = useWeeklyPreview()
  const team = data?.totw
  const slots = new Map(team?.players.map(p => [p.order, p]))
  const show = team && team.players.length === 11 && slots.size === 11 &&
    FORMATION_ROWS.flat().every(i => slots.get(i)?.teamCode?.trim() && slots.get(i)?.playerName?.trim()) &&
    new Set(team.players.map(p => p.teamCode.trim().toUpperCase() + '|' + p.playerName.trim().toLowerCase().replace(/\s+/g, ' '))).size === 11
  return (
    <a href="#totw" className="my-4 flex min-h-11 items-center gap-3 rounded-2xl border bg-card p-3 hover:underline sm:p-4">
      {show ? (
        <span aria-hidden="true" className="flex w-28 shrink-0 flex-col gap-1 rounded-xl bg-[#073e2d] p-2 text-white">
          {[...FORMATION_ROWS].reverse().map(row => (
            <span key={row[0]} className="flex justify-evenly">
              {row.map(i => <span key={i} className="text-[9px] font-bold">{slots.get(i)?.teamCode}</span>)}
            </span>
          ))}
        </span>
      ) : <Trophy className="size-5 shrink-0" />}
      <span className="min-w-0">
        <span className="block font-bold">Team of the Week</span>
        {show && <span className="text-xs text-muted-foreground">MW {team.matchweek} · {completeFanXI(team.players) ? 'Fan XI' : 'Provisional XI'}</span>}
      </span>
      <ArrowUpRight aria-hidden="true" className="ml-auto size-4 shrink-0" />
    </a>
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
  const weekly = useWeeklyPreview()
  const weeks = pilotWeeks(ballot.data, publishedEplWeeks)
  const [board, setBoard] = useState<'week' | 'season'>('week')
  const [pickedWeek, setPickedWeek] = useState<number | null>(null)
  const leaders = seasonLeaders(weeks, 'total')

  const latestTeam = weekly.data?.totw
  const latestWeek = latestTeam?.matchweek ?? (weekly.data?.matchweek && weekly.data.matchweek > 0 ? weekly.data.matchweek : null)
  const selectedWeek = pickedWeek ?? latestWeek
  const selectedQuery = useWeeklyBoard(selectedWeek, latestWeek)
  const isLatestSelected = selectedWeek !== null && selectedWeek === latestWeek
  const activeTeam = isLatestSelected ? latestTeam : selectedQuery.data?.totw
  const weekLoading = !isLatestSelected && selectedQuery.isFetching

  const weekTop5 = (activeTeam?.players ?? [])
    .filter(p => Boolean(boardMood(p)))
    .sort((a, b) => (b.pulseScore ?? -1) - (a.pulseScore ?? -1) || a.playerName.localeCompare(b.playerName))
    .slice(0, 5)
  const pilotWeekNumbers = new Set(weeks.map(w => w.matchweek))
  const selectedPilotEdition = selectedWeek !== null ? weeks.find(w => w.matchweek === selectedWeek) : undefined
  const pilotWeekLeaders = selectedPilotEdition ? seasonLeaders([selectedPilotEdition], 'average') : []
  // Tier 3 — honest fallback: the highest rated tracked appearances of the
  // week, straight from independent match ratings. No fan sentiment, no
  // invented quotes: each row shows the raw rating and links the rated match.
  const pilotLeaderIds = new Set(pilotWeekLeaders.map(leader => leader.player.playerId))
  const ratingOnlyRows = selectedWeek !== null
    ? matchRatingRowsForWeek(selectedWeek)
        .filter(row => !pilotLeaderIds.has(row.playerId))
        .slice(0, Math.max(0, 5 - pilotWeekLeaders.length))
    : []
  const showingPilotWeek = !weekLoading && weekTop5.length === 0 && (pilotWeekLeaders.length > 0 || ratingOnlyRows.length > 0)
  const hasAnyWeekData = Boolean(latestWeek !== null)
  const activeBoard = board === 'week' && hasAnyWeekData ? 'week' : 'season'
  const pilotMaxWeek = weeks.length ? Math.max(...weeks.map(week => week.matchweek)) : 14
  const isProvisionalWeek = Boolean(activeTeam && (activeTeam.provisional || !completeFanXI(activeTeam.players)))
  const availableWeeks = latestWeek
    ? Array.from({ length: latestWeek }, (_, idx) => latestWeek - idx)
    : []

  return (
    <>
      <h1 className="sr-only">Matchday</h1>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(17rem,1fr)]">
        <Fixtures />
        <aside aria-labelledby="watchlist-heading" className="min-w-0 self-start rounded-2xl border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-muted-foreground">Premier League · 2026/27</p>
            {activeBoard === 'week' && weekTop5.length > 0 && isProvisionalWeek && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-300">
                Provisional
              </span>
            )}
            {activeBoard === 'week' && showingPilotWeek && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                Match ratings
              </span>
            )}
            {activeBoard === 'season' && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                Through MW {pilotMaxWeek}
              </span>
            )}
          </div>
          <h2 id="watchlist-heading" className="mt-1 text-xl font-extrabold">
            {hasAnyWeekData || leaders.length ? 'Fans’ Choice · EPL Top 5' : 'Fans’ Choice · Player watchlist'}
          </h2>
          {hasAnyWeekData && (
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
                Season total
              </button>
            </div>
          )}
          {activeBoard === 'week' && availableWeeks.length > 0 && (
            <div className="mt-2.5 flex items-center gap-2">
              <label htmlFor="top5-matchweek" className="sr-only">
                Select matchweek
              </label>
              <select
                id="top5-matchweek"
                value={selectedWeek ?? latestWeek ?? ''}
                onChange={(e) => setPickedWeek(Number(e.target.value))}
                className="min-h-10 w-full rounded-lg border bg-background px-3 text-xs font-semibold hover:border-emerald-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                {availableWeeks.map((mw) => (
                  <option key={mw} value={mw}>
                    Matchweek {mw}{mw === latestWeek ? ' (Latest)' : pilotWeekNumbers.has(mw) ? ' (Archive)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
          {activeBoard === 'week' ? (
            weekLoading ? (
              <p role="status" className="py-6 text-center text-xs text-muted-foreground">
                Loading MW {selectedWeek} ratings…
              </p>
            ) : weekTop5.length > 0 && activeTeam ? (
              <table className="my-3 w-full table-fixed text-left text-sm">
                <caption className="pb-2 text-left text-xs text-muted-foreground">
                  MW {activeTeam.matchweek} · {isProvisionalWeek ? 'Provisional fan consensus · updates before Day+1 freeze' : 'Verified final fan consensus'}
                </caption>
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="w-8 py-2">Pos</th>
                    <th scope="col">Player</th>
                    <th scope="col" className="w-16 text-right">Mood</th>
                  </tr>
                </thead>
                <tbody>
                  {weekTop5.map((player, idx) => {
                    const mood = boardMood(player)
                    return (
                      <tr key={`${player.teamCode}-${player.playerName}`} className="border-t">
                        <td className="text-2xl">
                          <span className="sr-only">Rank {idx + 1}</span>
                          <span aria-hidden="true">{['🥇', '🥈', '🥉'][idx] ?? idx + 1}</span>
                        </td>
                        <th scope="row" className="py-1 pr-1 font-semibold [overflow-wrap:anywhere]">
                          <a className="flex min-h-11 min-w-11 items-center hover:underline" href="#totw">
                            <ClubLogo code={player.teamCode} size={26} />
                            <span className="ml-2">
                              {player.playerName}
                              <span className="block text-xs text-muted-foreground">
                                {player.teamCode} · {player.position}
                              </span>
                            </span>
                          </a>
                        </th>
                        <td className="text-right">
                          {mood && (
                            <a
                              href="#totw"
                              aria-label={`${player.playerName} · ${mood.label} · View evidence on Team of the Week`}
                              title={`${mood.label} · View evidence`}
                              className="my-1 inline-grid size-14 place-items-center rounded-2xl border bg-muted/40 text-4xl leading-none hover:bg-muted"
                            >
                              {mood.emoji}
                            </a>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            ) : showingPilotWeek ? (
              <table className="my-3 w-full table-fixed text-left text-sm">
                <caption className="pb-2 text-left text-xs text-muted-foreground">
                  {pilotWeekLeaders.length > 0
                    ? `MW ${selectedWeek} · Pilot match ratings (${selectedPilotEdition!.players.length} tracked appearances)${ratingOnlyRows.length ? ` · plus ${ratingOnlyRows.length} rating-only rows` : ''} · Tap an emoji for details`
                    : `MW ${selectedWeek} · Highest tracked match ratings · Match rating only, no fan sentiment assessed yet`}
                </caption>
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="w-8 py-2">Pos</th>
                    <th scope="col">Player</th>
                    <th scope="col" className="w-16 text-right">Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {pilotWeekLeaders.map(leader => {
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
                              <span className="ml-2">
                                {player.name}
                                <span className="block text-xs text-muted-foreground">
                                  {player.clubCode} · {player.position}
                                </span>
                              </span>
                            </a>
                          ) : player.name}
                        </th>
                        <td className="text-right">
                          <SeasonMood leader={leader} />
                        </td>
                      </tr>
                    )
                  })}
                  {ratingOnlyRows.map((row, i) => {
                    const rank = pilotWeekLeaders.length + i + 1
                    return (
                      <tr key={row.playerId} className="border-t">
                        <td className="text-2xl">
                          <span className="sr-only">Rank {rank}</span>
                          <span aria-hidden="true">{['🥇', '🥈', '🥉'][rank - 1] ?? rank}</span>
                        </td>
                        <th scope="row" className="py-1 pr-1 font-semibold [overflow-wrap:anywhere]">
                          <a className="flex min-h-11 min-w-11 items-center hover:underline" href={row.evidenceUrl} target="_blank" rel="noopener noreferrer">
                            <ClubLogo code={row.clubCode} size={26} />
                            <span className="ml-2">
                              {row.name}
                              <span className="block text-xs text-muted-foreground">
                                {row.clubCode} · {row.position}
                              </span>
                            </span>
                          </a>
                        </th>
                        <td className="text-right">
                          <a className="inline-flex min-h-11 flex-col items-end justify-center hover:underline" href={row.evidenceUrl} target="_blank" rel="noopener noreferrer">
                            <span className="font-semibold tabular-nums">{row.ratingValue.toFixed(1)}</span>
                            <span className="text-[10px] leading-tight text-muted-foreground">Match rating only</span>
                          </a>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            ) : (
              <div role="status" className="my-4 rounded-xl border bg-muted/30 px-3 py-5 text-center space-y-2">
                <p className="text-xs font-semibold text-foreground">
                  No fan ratings recorded for MW {selectedWeek} yet.
                </p>
                {latestWeek !== null && selectedWeek !== latestWeek && (
                  <button
                    type="button"
                    onClick={() => setPickedWeek(latestWeek)}
                    className="inline-flex min-h-9 items-center rounded-lg border bg-background px-3 text-xs font-semibold hover:bg-muted"
                  >
                    Back to MW {latestWeek}
                  </button>
                )}
              </div>
            )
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
          <details className="border-t py-2 text-sm">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">{hasAnyWeekData || leaders.length ? 'How to read the ratings' : 'How players qualify for the Top 5'}</summary>
            {!leaders.length && !hasAnyWeekData && <p className="mb-2">Open a player to read individual posts. A rating needs both a match rating and eligible sentiment.</p>}
            <p>{ratingRule} Club sentiment uses the current average of saved club votes, so fallback weeks can change. Weekly view ranks by fan consensus for the selected matchweek. Season total adds those weeks. Emojis always show the mean. Tied players share the same position.</p>
            {showingPilotWeek && ratingOnlyRows.length > 0 && (
              <p>Rows marked “Match rating only” are the highest rated tracked appearances of that matchweek, straight from independent match ratings. They have no assessed fan sentiment yet, so they show the raw rating and link to the rated match.</p>
            )}
            <ol className="mt-3 grid grid-cols-2 gap-2">{ratingLevels.map(level => (
              <li key={level.label} className="flex items-center gap-1 text-xs"><span className="text-xl">{level.emoji}</span>{level.label}</li>
            ))}</ol>
          </details>
          <a href={activeBoard === 'week' && !showingPilotWeek && weekTop5.length > 0 ? '#totw' : '/epl/standings/evidence'} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline">
            {activeBoard === 'week' && !showingPilotWeek && weekTop5.length > 0 ? `See full MW ${selectedWeek ?? latestWeek} evidence on Team of the Week` : 'See matchweek evidence for all pilot players'} <ArrowUpRight aria-hidden="true" className="size-4" />
          </a>
        </aside>
      </div>
      <WeeklyPreview />
      <DataXiPanel matchweek={selectedWeek} />
      <FansVsPerformance />
      <ClubBallot />
      <Results />
      <MatchdaySponsor slot="standings" />
      <nav
        aria-label="Explore"
        className="grid grid-cols-[repeat(auto-fit,minmax(min(8.5rem,100%),1fr))] gap-3"
      >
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
