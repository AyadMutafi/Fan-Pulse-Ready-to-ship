'use client'

import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, ChevronLeft, ChevronRight, MessagesSquare, Share2, Shield, Zap } from 'lucide-react'
import { boardMood, completeFanXI, fetchTOTW, FORMATION_ROWS, type TOTWPlayerData } from '@/lib/totw-view'
import { ArchiveSources } from './RankingHistory'
import DualTop5Boards from './DualTop5Boards'
import { TOTWPulseDialog } from './TOTWPulseDialog'
import { TOTWShareDialog } from './TOTWShareDialog'
import { PersonalXI } from './FanExtras'
import { FieldLines, WeeklyTile } from './WeeklyTile'

export default function TeamOfTheWeekTab() {
  const [type, setType] = useState<'totw' | 'flops'>('totw')
  const [week, setWeek] = useState<number | null>(null)
  const [selected, setSelected] = useState<TOTWPlayerData | null>(null)
  const [sharing, setSharing] = useState(false)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const reduced = useReducedMotion()
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['weekly-fan-xi', type, week],
    queryFn: ({ signal }) => fetchTOTW(week, type, signal),
    refetchInterval: 300_000,
    retry: false,
  })
  const mw = week ?? data?.matchweek ?? 0
  const lastWeek = Math.max(mw, data?.history?.lastWeek ?? 0)
  const crisis = type === 'flops'
  const team = data?.totw
  const provisional = team?.provisional === true
  const ready = team && team.type === type && team.matchweek === mw && completeFanXI(team.players)
  const samples = ready ? team.players.map(p => p.playerPosts ?? 0) : []
  const returnFocus = () => trigger.current?.focus()
  const line = crisis ? 'bg-rose-500' : 'bg-emerald-600'
  return (
    <section aria-labelledby="xi-title" className="mx-auto max-w-md pb-14">
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-muted p-1 text-xs font-black uppercase tracking-widest">
        {(['totw', 'flops'] as const).map((key) => {
          const Icon = key === 'totw' ? Zap : Shield
          return (
            <button
              key={key}
              aria-pressed={type === key}
              onClick={() => setType(key)}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-xl uppercase ${type === key ? (key === 'totw' ? 'bg-emerald-700 text-white shadow-md' : 'bg-rose-600 text-white shadow-md') : 'text-muted-foreground hover:text-foreground'}`}
            >
              <Icon aria-hidden size={16} />
              {key === 'totw' ? 'Elite XI' : 'Crisis XI'}
            </button>
          )
        })}
      </div>
      <div className="relative my-5 text-center">
        <h1
          id="xi-title"
          className={`text-[clamp(2rem,10.4vw,3rem)] font-black uppercase italic leading-none tracking-[-.055em] ${crisis ? 'text-rose-600 dark:text-rose-400' : ''}`}
          style={{ transform: 'scaleX(.92)' }}
        >
          {crisis ? 'Crisis Radar' : 'Pulse Elite'}
        </h1>
        <p className="mt-1.5 flex items-center justify-center gap-3 text-[10px] font-bold uppercase tracking-[.24em] text-muted-foreground">
          <span className={`h-0.5 w-9 ${line}`} />
          {crisis ? 'Flops of the week' : 'Stars of the week'}
          <span className={`h-0.5 w-9 ${line}`} />
        </p>
        {ready && (
          <p
            role="status"
            className={`mt-2 inline-flex w-fit items-center rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-[.18em] ${provisional ? 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-400' : 'border-emerald-700/50 bg-emerald-700/10 text-emerald-700 dark:text-emerald-300'}`}
          >
            {provisional ? 'Provisional · awaiting confirmation' : data?.history?.coverage?.[mw] ? 'Recovered archive' : 'Final · Day+1'}
          </p>
        )}
        {ready && (
          <p className="mt-1.5 text-xs text-muted-foreground">
            MW {mw} · {provisional ? 'Latest available reactions' : data?.history?.coverage?.[mw] ? 'Recovered lineup' : 'Locked lineup'} ·{' '}
            {Math.min(...samples)}–{Math.max(...samples)} reactions per player
          </p>
        )}
      </div>
      {mw > 0 && (
        <nav aria-label="Matchweek" className="my-3 flex items-center justify-between text-sm font-semibold">
          <button
            aria-label="Previous week"
            className="grid size-11 place-items-center rounded-full hover:bg-muted disabled:opacity-30"
            disabled={mw <= 1}
            onClick={() => setWeek(mw - 1)}
          >
            <ChevronLeft size={18} />
          </button>
          <select aria-label="Select matchweek" className="h-11 min-w-0 max-w-[68%] rounded-lg border bg-background px-2"
            value={mw} onChange={e => setWeek(Number(e.target.value))}>
            {Array.from({length:lastWeek}, (_,i) => lastWeek-i).map(w => (
              <option key={w} value={w}>Matchweek {w}{data?.history && !data.history.available.includes(w) ? (data.history.coverage?.[w] ? ' · Partial' : ' · No XI') : ''}</option>
            ))}
          </select>
          <button
            aria-label="Next week"
            className="grid size-11 place-items-center rounded-full hover:bg-muted disabled:opacity-30"
            disabled={mw >= lastWeek}
            onClick={() => setWeek(mw + 1)}
          >
            <ChevronRight size={18} />
          </button>
        </nav>
      )}
      {isPending ? (
        <p role="status" className="py-16 text-center text-sm">
          Checking fan posts…
        </p>
      ) : isError && !data ? (
        <div role="alert" className="text-center">
          Couldn’t load the weekly board.{' '}
          <button className="min-h-11 underline" onClick={() => refetch()}>
            Retry
          </button>
        </div>
      ) : ready ? (
        <div
          aria-label={(provisional ? 'Provisional ' : '') + (crisis ? 'Crisis XI pitch' : 'Elite XI pitch')}
          className={`relative flex w-full max-w-full aspect-[.76] min-h-[418px] flex-col justify-around overflow-hidden rounded-[2rem] border-2 px-2 py-4 shadow-lg ${crisis ? 'border-rose-900/30 bg-rose-200 dark:bg-rose-950' : 'border-emerald-950/15 bg-emerald-900/35 dark:bg-emerald-950'}${provisional ? ' saturate-[.85]' : ''}`}
        >
          <FieldLines />
          {[...FORMATION_ROWS].reverse().map((row) => (
            <div key={row[0]} className="relative flex items-center justify-around">
              {row.map((slot) => {
                const player = team.players.find((p) => p.order === slot)!
                const mood = boardMood(player)
                if (!mood || !player.evidenceUrl) return null
                return (
                  <motion.button
                    key={slot}
                    whileHover={reduced ? undefined : { scale: 1.04 }}
                    whileTap={reduced ? undefined : { scale: 0.96 }}
                    aria-label={
                      player.playerName +
                      ', ' +
                      player.teamCode +
                      ', ' +
                      mood.score +
                      ' out of 100 observed fan mood, ' +
                      mood.label
                    }
                    onClick={(e) => {
                      trigger.current = e.currentTarget
                      setSelected(player)
                    }}
                    className="flex w-1/4 min-w-0 flex-col items-center rounded-xl px-0.5 focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <WeeklyTile player={player} flops={crisis} />
                  </motion.button>
                )
              })}
            </div>
          ))}
        </div>
      ) : (
        <div
          className={`rounded-3xl border px-5 py-8 text-center ${crisis ? 'bg-rose-500/5' : 'bg-emerald-500/5'}`}
        >
          <MessagesSquare className={`mx-auto mb-4 size-8 ${crisis ? 'text-rose-500' : 'text-emerald-500'}`} />
          <h2 className="text-lg font-bold">Waiting for fan reactions</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            The lineup opens when every position has a player backed by verified fan posts.
          </p>
          <ArchiveSources history={data?.history} />
          {!!data?.latestFanWeek && mw !== data.latestFanWeek && (
            <button className="min-h-11 text-sm font-semibold underline" onClick={() => setWeek(null)}>
              View latest verified XI · MW {data.latestFanWeek}
            </button>
          )}
          {data?.discussions?.slice(0, 3).map((d) => (
            <a
              key={d.url}
              href={d.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 block rounded-xl border bg-card p-3 text-left text-sm"
            >
              <strong className="flex items-center justify-between">
                {d.home} v {d.away} · {d.source}
                <ArrowUpRight size={16} />
              </strong>
              <span className="mt-1 block text-muted-foreground">{d.summary}</span>
            </a>
          ))}
        </div>
      )}
      {ready && (
        <button
          className="mx-auto flex min-h-11 items-center gap-2 text-sm font-bold"
          onClick={(e) => {
            trigger.current = e.currentTarget
            setSharing(true)
          }}
        >
          <Share2 size={15} />
          Share XI
        </button>
      )}
      {ready && !crisis && <PersonalXI key={mw} week={mw} team={team.players}/>}
      {mw > 0 && <DualTop5Boards matchweek={mw} />}
      {selected && (
        <TOTWPulseDialog
          player={selected}
          flops={crisis}
          provisional={provisional}
          onClose={() => setSelected(null)}
          onReturnFocus={returnFocus}
        />
      )}
      {ready && sharing && (
        <TOTWShareDialog data={team} onClose={() => setSharing(false)} onReturnFocus={returnFocus} />
      )}
    </section>
  )
}
