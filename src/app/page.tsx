'use client'

import { useState, useEffect, useSyncExternalStore } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { AlertTriangle, Sparkles, Trophy } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import QueryProvider from '@/providers/QueryProvider'
import Matchday from '@/components/Matchday'
import type { SentimentPlayer } from '@/types'
import TopHeader from '@/components/TopHeader'
import Navigation, { tabForHash } from '@/components/Navigation'
import TransfersTab from '@/components/tabs/TransfersTab'
import TeamOfTheWeekTab from '@/components/TeamOfTheWeekTab'
import FPLTab from '@/components/FPLTab'
import { useLanguage } from '@/context/LanguageContext'
import { BALLON_DOR_FRAMING } from '@/lib/ballon-dor'
import { Badge } from '@/components/ui/badge'
import { TournamentRetroModal } from '@/components/TournamentRetroTab'
import { CardCollectionModal } from '@/components/CardCollectionModal'
import { ShareNudge } from '@/components/ShareNudge'
import PlayerCard from '@/components/PlayerCard'
import { getCardTier } from '@/lib/player-card-tiers'
import { VERIFIED_YOUNG_BREAKOUT_NAMES } from '@/lib/player-card-tiers'
import type { PlayerCardData } from '@/lib/player-card-data'
import { fromSentimentPlayer } from '@/lib/player-card-data'
import { useCardCollection } from '@/hooks/use-card-collection'

function getSentimentColor(score: number) {
  if (score >= 80) return 'text-[#10B981]'
  if (score >= 50) return 'text-[#FF6B35]'
  return 'text-[#EF4444]'
}

interface BallonDorContender {
  name: string
  nationCode: string
  position: string
  clubName: string
  clubCode: string
  ballonDorScore: number
  trend: 'rising' | 'stable' | 'falling'
  reason: string
  awardWon?: string
  verifiedMatchFact: string
}
interface BallonDorData {
  contenders: BallonDorContender[]
  movers: { biggestRiser: BallonDorContender | null; biggestFaller: BallonDorContender | null }
  framing: {
    title: string
    subtitle: string
    tagline: string
    disclaimer: string
    lastUpdated: string
    ceremonyDate: string
    /** Additive PR #9 fields; optional while the previous API is cached. */
    status?: 'concluded'
    nextRace?: string
  }
}

function Archive({ onOpenCardCollection, onOpenTournamentRetro }: {
  onOpenTournamentRetro: () => void
  onOpenCardCollection: () => void
}) {
  // Static edition copy is authoritative even while the API is unavailable or
  // serving an older cached payload. PR #9 supplies the concluded framing.
  const framing: BallonDorData['framing'] = BALLON_DOR_FRAMING
  const isBallonDorConcluded = framing.status === 'concluded'

  // ── Card data converters (verified data → PlayerCardData) ──────────────────
  // These map the API responses to the unified PlayerCardData shape using the
  // verified tier logic from player-card-tiers.ts. NO scores are invented.
  const ballonDorToCardData = (c: BallonDorContender): PlayerCardData => {
    const isAwardWinner = !!c.awardWon
    const isYoungBreakout = VERIFIED_YOUNG_BREAKOUT_NAMES.has(c.name)
    return {
      id: `ballon-dor:${c.name}`,
      name: c.name,
      nationCode: c.nationCode,
      position: c.position,
      pulseScore: c.ballonDorScore,
      scoreLabel: "App composite",
      trend: c.trend,
      clubName: c.clubName,
      clubCode: c.clubCode,
      isAwardWinner,
      awardName: c.awardWon,
      isYoungBreakout,
      tier: getCardTier(c.ballonDorScore, c.trend, isAwardWinner, isYoungBreakout),
      verifiedNote: c.verifiedMatchFact,
      source: isBallonDorConcluded ? "Ballon d'Or archive" : framing.title,
    }
  }

  const { markSeen: markCardSeen } = useCardCollection()
  const [ballonDor, setBallonDor] = useState<BallonDorData | null>(null)
  const [ballonDorLoading, setBallonDorLoading] = useState(true)
  const [showAllBallonDor, setShowAllBallonDor] = useState(false)
  // ── NEW: Fetch Ballon d'Or data (cached 1h server-side) ──
  useEffect(() => {
    let cancelled = false
    async function loadBallonDor() {
      setBallonDorLoading(true)
      try {
        const res = await fetch('/api/ballon-dor', { signal: AbortSignal.timeout(15_000) })
        if (!res.ok) return
        const data = await res.json()
        if (cancelled) return
        if (data && Array.isArray(data.contenders) && data.movers) {
          setBallonDor(data as BallonDorData)
        }
      } catch (err) {
        console.error('Failed to fetch Ballon d\'Or:', err)
      } finally {
        if (!cancelled) setBallonDorLoading(false)
      }
    }
    loadBallonDor()
    return () => { cancelled = true }
  }, [])

  // ── Ballon d'Or: derived display values ──
  const ballonDorVisible = ballonDor
    ? showAllBallonDor
      ? ballonDor.contenders
      : ballonDor.contenders.slice(0, 8)
    : []
  const ballonDorHiddenCount = ballonDor
    ? Math.max(0, ballonDor.contenders.length - 8)
    : 0

  return (
      <section aria-labelledby="ballon-dor-heading" data-testid="ballon-dor-section">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded-lg bg-[#F59E0B]/15">
            <Trophy className="size-4 text-[#F59E0B]" />
          </div>
          <div>
            <h2 id="ballon-dor-heading" className="text-base font-bold tracking-tight text-[#1A1A1A] dark:text-white">
              {framing.title}
            </h2>
            <p className="text-[11px] text-[#666] dark:text-[#CCCCCC]">
              {framing.subtitle}
            </p>
          </div>
          {isBallonDorConcluded && (
            <Badge variant="outline" className="border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 text-[10px] tracking-wider">
              ARCHIVAL
            </Badge>
          )}
          <Button
            onClick={onOpenTournamentRetro}
            variant="outline"
            size="sm"
            className="ml-auto gap-1.5 text-[11px] h-auto min-h-7 whitespace-normal"
          >
            <Trophy className="size-3.5 shrink-0" />
            Team of the Tournament
          </Button>
          {/* Card Collection button — opens the gamification modal */}
          <Button
            onClick={onOpenCardCollection}
            variant="outline"
            size="sm"
            className="gap-1.5 border-[#6C2BD9]/20 text-[#6C2BD9] dark:text-[#8B5CF6] dark:border-[#8B5CF6]/20 hover:bg-[#6C2BD9]/5 dark:hover:bg-[#8B5CF6]/10 text-[11px] h-7"
          >
            <Sparkles className="size-3.5" />
            Cards
          </Button>
        </div>

        <Card className="glass-card border-[#E0E0E0]/50 dark:border-white/5">
          <CardContent className="p-4">
            <p className="mb-3 text-[11px] text-[#666] dark:text-[#CCCCCC]">
              Scores are app-internal composites, not official statistics or predictions.
            </p>
            {/* Historical movement is labelled explicitly; no live/pulse animation. */}
            {ballonDor && (ballonDor.movers.biggestRiser || ballonDor.movers.biggestFaller) && (
              <div aria-label={isBallonDorConcluded ? 'Archival trend data' : 'Trend data'} className="mb-3 flex flex-wrap items-center gap-2 text-[10px] font-semibold">
                <span className="text-slate-500 dark:text-slate-400">
                  {isBallonDorConcluded ? 'Archival trend data' : 'Trend data'}
                </span>
                {ballonDor.movers.biggestRiser && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    Riser: {ballonDor.movers.biggestRiser.name} ↑
                  </span>
                )}
                {ballonDor.movers.biggestFaller && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    Faller: {ballonDor.movers.biggestFaller.name} ↓
                  </span>
                )}
              </div>
            )}

            {/* Ranked cards — #1 hero + compact cards grid */}
            {ballonDorLoading ? (
              <p role="status" className="py-6 text-center text-sm text-[#666] dark:text-[#CCCCCC]">
                Loading archived records…
              </p>
            ) : ballonDorVisible.length === 0 ? (
              <p role="status" className="py-6 text-center text-sm text-[#666] dark:text-[#CCCCCC]">
                Awaiting archived records — no ranking is available.
              </p>
            ) : (
              <div className="space-y-3">
                {/* #1 hero card — displayed prominently */}
                {ballonDorVisible[0] && (
                  <div className="flex flex-col items-center gap-2 sm:flex-row sm:items-center sm:gap-4">
                    <PlayerCard data={ballonDorToCardData(ballonDorVisible[0])} archival={isBallonDorConcluded} size="full" onView={markCardSeen} />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="brutalist-number text-2xl font-black text-[#F59E0B]">#{1}</span>
                        <span className="text-xs font-bold text-[#666] dark:text-[#CCCCCC]">{isBallonDorConcluded ? 'archival rank' : 'contender'}</span>
                      </div>
                      <p className="text-xs text-[#666] dark:text-[#CCCCCC] leading-relaxed line-clamp-3">
                        {ballonDorVisible[0].reason}
                      </p>
                      <p className="text-[10px] italic text-[#6B7280] dark:text-gray-400 line-clamp-2">
                        {ballonDorVisible[0].verifiedMatchFact}
                      </p>
                    </div>
                  </div>
                )}

                {/* #2-N compact cards grid */}
                {ballonDorVisible.length > 1 && (
                  <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 place-items-center pt-2 border-t border-[#E0E0E0]/50 dark:border-white/5">
                    {ballonDorVisible.slice(1).map((c, i) => (
                      <div
                        key={c.name}
                        className="flex flex-col items-center gap-1"
                      >
                        <span className="text-[10px] font-black text-[#F59E0B]">#{i + 2}</span>
                        <PlayerCard data={ballonDorToCardData(c)} archival={isBallonDorConcluded} size="compact" onView={markCardSeen} />
                      </div>
                    ))}
                  </div>
                )}

                {/* See full rankings toggle */}
                {ballonDorHiddenCount > 0 && (
                  <button
                    onClick={() => setShowAllBallonDor(!showAllBallonDor)}
                    className="w-full rounded-lg border border-[#E0E0E0]/50 dark:border-white/10 py-1.5 text-[10px] font-bold text-[#6C2BD9] dark:text-[#8B5CF6] hover:bg-[#6C2BD9]/5 dark:hover:bg-[#8B5CF6]/10 transition-colors focus-visible:ring-2 focus-visible:ring-[#6C2BD9] focus-visible:ring-offset-2"
                  >
                    {showAllBallonDor ? '▲ Show top 8' : `▼ See full rankings (+${ballonDorHiddenCount} more)`}
                  </button>
                )}
              </div>
            )}

            {/* Edition copy remains available independently of the API request. */}
            <div className="mt-3 border-t border-[#E0E0E0]/50 dark:border-white/5 pt-3">
              <p className="text-[11px] italic text-[#666] dark:text-[#CCCCCC]">
                {framing.tagline}
              </p>
              <p className="mt-1 text-[11px] text-[#6B7280] dark:text-gray-400">
                Archive reference date: {framing.lastUpdated} · {framing.ceremonyDate}
              </p>
              {framing.nextRace && (
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{framing.nextRace}</p>
              )}
            </div>
          </CardContent>
        </Card>
      </section>

  )
}

type MoodFilter = 'ALL' | 'on_fire' | 'under_pressure' | 'crisis'

function SentimentsTab() {
  const { t } = useLanguage()
  const [filter, setFilter] = useState<MoodFilter>('ALL')
  const [attempt, retry] = useState(0)
  const [players, setPlayers] = useState<SentimentPlayer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { markSeen: markCardSeen } = useCardCollection()

  const moods: { id: MoodFilter; labelKey: string; emoji: string }[] = [
    { id: 'ALL', labelKey: 'sentiments.all', emoji: '🌐' },
    { id: 'on_fire', labelKey: 'sentiments.on_fire', emoji: '🔥' },
    { id: 'under_pressure', labelKey: 'sentiments.under_pressure', emoji: '😤' },
    { id: 'crisis', labelKey: 'sentiments.crisis', emoji: '😰' },
  ]

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch('/api/sentiments')
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        if (cancelled) return
        setPlayers(Array.isArray(data.players) ? data.players : [])
      } catch (err) {
        console.error('Failed to fetch sentiments:', err)
        if (!cancelled) setError('Failed to load player sentiments. Please try again.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [attempt])

  const filtered = filter === 'ALL' ? players : players.filter(p => p.label === filter)

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-1"
      >
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-2xl font-bold tracking-tight text-[#1A1A1A] dark:text-white">
            World Cup 2026 archive
          </h2>
          {!loading && !error && (
            <span className="text-xs font-semibold text-[#666] dark:text-[#CCCCCC]">
              {filtered.length} {filtered.length === 1 ? 'player' : 'players'}
            </span>
          )}
        </div>
        <p className="text-sm text-[#666] dark:text-[#CCCCCC]">Historical player ratings from Fan Pulse. Premier League reactions are shown separately on Home.</p>
      </motion.div>

      {/* Filter pills — mood filters */}
      <div className="glass-card rounded-2xl p-2 flex gap-2 overflow-x-auto scrollbar-none">
        {moods.map((mood) => {
          const isActive = filter === mood.id
          return (
            <button
              key={mood.id}
              onClick={() => setFilter(mood.id)}
              className={`
                shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-all duration-200 focus-visible:ring-2 focus-visible:ring-[#6C2BD9] focus-visible:ring-offset-2
                ${isActive
                  ? 'bg-[#6C2BD9] text-white shadow-md shadow-[#6C2BD9]/20'
                  : 'bg-[#F8F9FA] dark:bg-[#2D2D2D] text-[#666] dark:text-[#CCCCCC] border border-[#E0E0E0] dark:border-white/10 hover:border-[#6C2BD9]/30'
                }
              `}
            >
              <span className="mr-1">{mood.emoji}</span>
              {t(mood.labelKey)}
            </button>
          )
        })}
      </div>

      {/* Loading skeleton */}
      {loading && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <Card key={i} className="glass-card border-[#E0E0E0]/50 dark:border-white/5 shadow-[0_2px_4px_rgba(0,0,0,0.05)] dark:shadow-none">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="size-7 rounded-full bg-[#F8F9FA] dark:bg-[#2D2D2D] skeleton-shimmer" />
                    <div className="space-y-1.5">
                      <div className="h-3 w-24 rounded bg-[#F8F9FA] dark:bg-[#2D2D2D] skeleton-shimmer" />
                      <div className="h-2 w-12 rounded bg-[#F8F9FA] dark:bg-[#2D2D2D] skeleton-shimmer" />
                    </div>
                  </div>
                  <div className="space-y-1.5 text-right">
                    <div className="h-6 w-10 rounded bg-[#F8F9FA] dark:bg-[#2D2D2D] skeleton-shimmer ml-auto" />
                    <div className="h-2 w-8 rounded bg-[#F8F9FA] dark:bg-[#2D2D2D] skeleton-shimmer ml-auto" />
                  </div>
                </div>
                <div className="mt-3 h-1.5 w-full rounded-full bg-[#F8F9FA] dark:bg-[#2D2D2D] skeleton-shimmer" />
                <div className="mt-2 h-2 w-20 rounded bg-[#F8F9FA] dark:bg-[#2D2D2D] skeleton-shimmer" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Error state */}
      {!loading && error && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#EF4444]/20 bg-[#EF4444]/5 py-12 text-center">
          <AlertTriangle className="size-8 text-[#EF4444] mb-3" />
          <p className="text-sm font-semibold text-[#1A1A1A] dark:text-white">{error}</p>
          <Button
            onClick={() => retry(n => n + 1)}
            className="mt-4 bg-[#6C2BD9] hover:bg-[#5A1FBF] text-white text-xs font-bold h-8 rounded-lg"
          >
            Retry
          </Button>
        </div>
      )}

      {/* Player sentiment cards — FUT-style emoji cards */}
      {!loading && !error && (
        <>
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E0E0E0]/50 dark:border-white/5 bg-[#F8F9FA] dark:bg-[#2D2D2D] py-12 text-center">
              <span className="text-3xl mb-2">🤷</span>
              <p className="text-sm font-semibold text-[#666] dark:text-[#CCCCCC]">No archived players match this filter.</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 place-items-center">
              {filtered.map((player, i) => {
                const cardData = fromSentimentPlayer(player)
                const labelKey = player.label === 'on_fire'
                  ? 'sentiments.on_fire'
                  : player.label === 'under_pressure'
                    ? 'sentiments.under_pressure'
                    : 'sentiments.crisis'
                return (
                  <motion.div
                    key={player.id}
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: i * 0.05 }}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <PlayerCard data={cardData} archival size="compact" onView={markCardSeen} />
                    <div className="flex items-center gap-1.5">
                      <div className="sentiment-bar w-20">
                        <div
                          className={`sentiment-bar-fill ${player.pulseScore >= 80 ? 'sentiment-positive' : player.pulseScore >= 50 ? 'sentiment-neutral' : 'sentiment-negative'}`}
                          style={{ width: `${player.sentiment}%` }}
                        />
                      </div>
                      <span className={`text-[10px] font-semibold ${getSentimentColor(player.pulseScore)}`}>
                        {t(labelKey)}
                      </span>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function subscribeToTab(update: () => void) {
  const change = () => {
    update()
    window.scrollTo(0, 0)
  }
  window.addEventListener('hashchange', change)
  return () => window.removeEventListener('hashchange', change)
}

export default function Home() {
  const activeTab = useSyncExternalStore(subscribeToTab, () => tabForHash(window.location.hash), () => 'home' as const)
  const [showRetro, setShowRetro] = useState(false)
  const [showCardCollection, setShowCardCollection] = useState(false)
  const [archive, setArchive] = useState(false)

  return (
    <QueryProvider>
      <div className="min-h-screen glass-bg-gradient">
      <div className="flex">
        <Navigation activeTab={activeTab} />
        <div className="flex-1 md:pt-[68px] min-w-0 min-h-screen flex flex-col">
          <TopHeader activeTab={activeTab} />

          <main className="mx-auto w-full max-w-5xl px-4 py-5">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                // `main-content-wrapper` class provides a CSS-only fadeInUp
                // fallback so content is visible even if Framer Motion / JS is
                // delayed. The keyframe animation in globals.css runs on mount
                // and sets opacity:1 + transform:none after 0.5s. Framer Motion
                // then takes over and may re-animate — both paths land visible.
                className="main-content-wrapper"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
              >

                {activeTab === 'home' && (
                  <div className="space-y-6">
                    <Matchday />
                    {'status' in BALLON_DOR_FRAMING && BALLON_DOR_FRAMING.status === 'concluded' && <details open={archive} onToggle={e => setArchive(e.currentTarget.open)} className="border-t pt-3">
                      <summary className="cursor-pointer py-3 text-sm font-semibold">2026 archive · Awards and tournament cards</summary>
                      {archive && <Archive
                        onOpenCardCollection={() => setShowCardCollection(true)}
                        onOpenTournamentRetro={() => setShowRetro(true)}
                      />}
                    </details>}
                  </div>
                )}
                {activeTab === 'sentiments' && <SentimentsTab />}
                {activeTab === 'totw' && <TeamOfTheWeekTab />}
                {activeTab === 'fpl' && <FPLTab />}
                {activeTab === 'transfers' && <TransfersTab />}
              </motion.div>
            </AnimatePresence>
          </main>


          <footer className="mt-auto border-t px-4 pb-24 md:pb-5 pt-4 text-center text-xs text-muted-foreground">
            Fan Pulse · Player photos from Wikipedia and Wikimedia Commons · <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA</a>
          </footer>
        </div>
      </div>
      <TournamentRetroModal open={showRetro} onOpenChange={setShowRetro} />

      {/* ── Card Collection modal (gamification) ──────────────────────────── */}
      <CardCollectionModal open={showCardCollection} onOpenChange={setShowCardCollection} />

      {/* ── Share nudge (appears after viewing 5 cards) ──────────────────── */}
      <ShareNudge />
    </div>
    </QueryProvider>
  )
}
