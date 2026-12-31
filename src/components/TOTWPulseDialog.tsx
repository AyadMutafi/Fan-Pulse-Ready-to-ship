'use client'

import { LiveCount } from './LiveNumbers'
import { observedMood } from '@/lib/observed-mood'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, Check, Radio } from 'lucide-react'
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { TOKENS } from '@/lib/design-tokens'
import { boardMood, playerMood, validScore, type TOTWPlayerData } from '@/lib/totw-view'
import { findEPLClub } from '@/lib/epl-clubs'
import { WeeklyCrest } from './WeeklyTile'

const persona = {
  Outstanding: 'Absolute sovereign',
  Excellent: 'Fan favourite',
  'Box Office': 'Crowd pleaser',
  Good: 'Winning fans over',
  Mixed: 'Divided opinions',
  'Below average': 'Under pressure',
  Disappointing: 'On thin ice',
  Poor: 'Losing support',
  'Very poor': 'In the fire',
  Dreadful: 'Fans furious',
} as const
const channels = [
  ['reddit', 'Reddit score', 'Matchday discussion'],
  ['x', 'X signal', 'Momentum feedback'],
] as const

export function TOTWPulseDialog({
  flops,
  player,
  provisional,
  onClose,
  onReturnFocus,
}: {
  flops: boolean
  player: TOTWPlayerData
  provisional?: boolean
  onClose: () => void
  onReturnFocus: () => void
}) {
  const reduced = useReducedMotion()
  const mood = boardMood(player)
  const observation = player.stats && observedMood(player.stats, player.evidenceUrl)
  const tier = playerMood(mood?.score)
  if (!mood || !player.evidenceUrl || !tier || !player.quote) return null
  const mix = channels.flatMap(([key, label, caption]) => {
    const score = player.sources?.[key]
    return validScore(score) ? [{ key, label, caption, score: Math.floor(score) }] : []
  })
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onClose()
      }}
    >
      <DialogContent
        style={{ borderColor: TOKENS.mixed }}
        className="max-h-[92dvh] max-w-[min(23rem,calc(100%-2rem))] overflow-y-auto rounded-3xl p-4 sm:max-w-sm data-[state=open]:animate-none data-[state=closed]:animate-none [&>[data-slot=dialog-close]]:grid [&>[data-slot=dialog-close]]:size-11 [&>[data-slot=dialog-close]]:place-items-center [&>[data-slot=dialog-close]]:rounded-full [&>[data-slot=dialog-close]]:bg-muted"
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          onReturnFocus()
        }}
      >
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15 }}
          className="space-y-4"
        >
          <div className="text-center">
            <div className="relative mx-auto mb-3 grid size-16 place-items-center rounded-full border-2 border-emerald-600 bg-white text-[42px] leading-none shadow-md">
              {mood && player.evidenceUrl && (
                <span role="img" aria-label={mood.label}>
                  {mood.emoji}
                </span>
              )}
              <span className="absolute -bottom-1 -right-1">
                <WeeklyCrest code={player.teamCode} size={26} />
              </span>
            </div>
            <DialogTitle className="text-2xl font-black uppercase italic leading-none tracking-tight">
              {player.playerName}
            </DialogTitle>
            <DialogDescription className="mt-1 text-[10px] font-black uppercase tracking-[.14em] text-emerald-700 dark:text-emerald-300">
              {findEPLClub(player.teamCode)?.name ?? player.teamCode} · {flops ? 'Crisis Radar' : 'Pulse Elite'}
            </DialogDescription>
            {provisional && (
              <span className="mx-auto mt-1.5 block w-fit rounded-full border border-amber-500/60 bg-amber-500/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-[.18em] text-amber-700 dark:text-amber-400">
                Provisional · pre-freeze
              </span>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-2 text-[10px] font-bold uppercase tracking-wide">
            <div className="rounded-xl bg-muted p-3">
              <dt>Fan mood</dt>
              <dd className="mt-1 text-3xl font-black italic leading-none text-orange-600 dark:text-orange-400">
                {mood.score}/100
              </dd>
            </div>
            <div className="rounded-xl bg-muted p-3">
              <dt>Fan reaction</dt>
              <dd className="mt-1 text-xs font-black italic text-emerald-700 dark:text-emerald-300">
                {observation?.early ? tier.label+' · early sample' : persona[tier.label]}
              </dd>
            </div>
          </dl>
          {observation && (
            <p className="text-sm text-center">
              <LiveCount value={observation.positive}/> of <LiveCount value={observation.total}/> positive{observation.early ? ' · Early sample' : ''}
              <span className="block text-xs text-muted-foreground">Support lower bound {observation.supportFloor}% · Wilson interval</span>
            </p>
          )}
          {mix.length > 0 && (
            <section className="space-y-2">
              <h3 className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Intelligence source mix
                <span className="flex items-center gap-0.5 text-[9px] text-emerald-700 dark:text-emerald-300">
                  <Check size={13} />
                  Verified
                </span>
              </h3>
              {mix.map(({ key, label, caption, score }) => (
                <div key={key} className="rounded-xl border p-3 shadow-sm">
                  <div className="flex items-center justify-between text-xs font-black uppercase">
                    {label}
                    <span className="text-lg italic">{score}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={label}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={score}
                    className="my-1 h-1.5 overflow-hidden rounded-full bg-muted"
                  >
                    <div className="h-full rounded-full bg-emerald-600" style={{ width: score + '%' }} />
                  </div>
                  <p className="text-[11px] text-muted-foreground">{caption}</p>
                </div>
              ))}
            </section>
          )}
          <section className="rounded-xl border p-3">
            <p className="mb-2 text-xs text-muted-foreground">
              Selection basis · <LiveCount value={player.playerPosts}/>{' '}
              {player.stats?.epl == null
                ? 'reactions · Fan only'
                : player.bpsMatches
                  ? 'reactions · 70% fans + 30% BPS percentile'
                  : 'reactions · 70% fans + 30% EPL'}{' '}
              · The emoji shows observed mood only.
            </p>
            {player.bpsMatches && player.officialUrl && (
              <a
                className="block mb-2 text-xs underline"
                href={player.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Official FPL BPS · {player.bpsMatches.map((m) => m.bps).join(' / ')} · FanPulse percentile{' '}
                {player.stats?.epl?.toFixed(1)}
              </a>
            )}
            <h3 className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              <Radio size={14} className="text-emerald-600" />
              Digital signal
            </h3>
            <blockquote className="my-2 break-words text-sm font-medium italic">“{player.quote}”</blockquote>
            <a
              href={player.evidenceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 underline dark:text-emerald-300"
            >
              Read original post <ArrowUpRight size={14} />
            </a>
          </section>
          <DialogClose className="min-h-11 w-full rounded-xl bg-emerald-700 text-sm font-black uppercase tracking-wider text-white hover:bg-emerald-800">
            Done
          </DialogClose>
        </motion.div>
      </DialogContent>
    </Dialog>
  )
}
