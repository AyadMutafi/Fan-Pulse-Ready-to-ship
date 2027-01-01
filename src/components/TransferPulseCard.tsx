'use client'

import {track} from '@/lib/visitor-events'
import { LiveCount, ReactionBar } from './LiveNumbers'
import TransferReactions, { type ReactionSample } from './TransferReactions'
import { useState, useSyncExternalStore } from 'react'
import { ArrowRight, BadgeCheck, Share2 } from 'lucide-react'
import ClubLogo from '@/components/common/ClubLogo'
import ShareableTransferCard from '@/components/ShareableTransferCard'

export interface TransferSagaSummary {
  id: string
  playerName: string
  playerNationCode: string
  fromClubCode: string
  fromClubName: string
  toClubCode: string
  toClubName: string
  status: string
  feeReported: string
  tier1Count: number
  fanReadLikelihood: number
  buzzVolume: number
  buzzTrend: string
  excitedPct: number
  skepticalPct: number
  dreadingPct: number
  avgSentiment: number
  social?: ReactionSample
  firstReportedAt: string
  lastUpdatedAt: string
  resolvedAt: string | null
  resolutionUrl: string | null
  resolutionNotes?: string | null
  playerPhotoUrl?: string | null
  topSources: {
    journalistName: string
    journalistHandle: string
    outlet: string
    url: string | null
    headline: string
    reportedAt: string
  }[]
  // ── Fan vote aggregation (from /api/transfers) ──
  voteCounts?: {
    good: number
    mixed: number
    bad: number
    total: number
  }
  credibilityLabel?: string
}

interface TransferPulseCardProps {
  saga: TransferSagaSummary
  onClick: (saga: TransferSagaSummary) => void
}

function statusBadge(status: string): { label: string; cls: string } | null {
  if (status === 'completed') return { label: 'DONE', cls: 'bg-[#10B981]/15 text-[#10B981]' }
  if (status === 'debunked') return { label: 'DEBUNKED', cls: 'bg-[#EF4444]/15 text-[#EF4444] line-through' }
  return null
}

function subscribeToVotes(change: () => void) {
  window.addEventListener('storage', change)
  return () => window.removeEventListener('storage', change)
}

export default function TransferPulseCard({ saga, onClick }: TransferPulseCardProps) {
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null)
  const sBadge = statusBadge(saga.status)
  const topSrc = saga.topSources?.[0]

  // ── Fan voting state ──
  const [savedVote, setSavedVote] = useState<string | null>(null)
  const [voteError, setVoteError] = useState(false)
  const storedVote = useSyncExternalStore(subscribeToVotes, () => {
    try { return localStorage.getItem(`transfer_vote_${saga.id}`) } catch { return null }
  }, () => null)
  const userVote = savedVote ?? storedVote
  const [voteCounts, setVoteCounts] = useState(saga.voteCounts ?? { good: 0, mixed: 0, bad: 0, total: 0 })
  const [voting, setVoting] = useState(false)
  const [showShareCard, setShowShareCard] = useState(false)

  // Compute live percentages
  const total = voteCounts.total
  const pulseScore = total > 0
    ? Math.round(((voteCounts.good * 10 + voteCounts.mixed * 5 + voteCounts.bad * 0) / total) * 10) / 10
    : 0
  // Handle vote
  async function handleVote(vote: 'good' | 'mixed' | 'bad', e: React.MouseEvent) {
    e.stopPropagation() // Don't trigger card click
    if (voting || userVote === vote) return

    setVoting(true)
    setVoteError(false)
    try {
      const key = 'fan_session_id'
      const sessionId = localStorage.getItem(key) || crypto.randomUUID()
      localStorage.setItem(key, sessionId)
      const res = await fetch(`/api/transfers/${saga.id}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vote, sessionId }),
      })
      if (!res.ok) throw new Error('Vote rejected')
      const data = await res.json()
      if (!data.success || data.userVote !== vote || !data.voteCounts) throw new Error('Vote unconfirmed')
      track('vote_cast','heat')
      setVoteCounts(data.voteCounts)
      setSavedVote(vote)
      try { localStorage.setItem(`transfer_vote_${saga.id}`, vote) } catch { /* Server already confirmed. */ }
    } catch {
      setVoteError(true)
    } finally {
      setVoting(false)
    }
  }

  return (
    <div
      onClick={() => onClick(saga)}
      className="group relative flex min-w-0 flex-col w-full bg-card text-card-foreground text-left rounded-2xl border border-[#E0E0E0] dark:border-white/10 p-4 hover:shadow-lg transition-all duration-200 cursor-pointer focus-visible:ring-2 focus-visible:ring-[#00A862] focus-visible:ring-offset-2"
    >
      {/* Report status */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-1.5">
        {sBadge && (
          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wider ${sBadge.cls}`}>
            {sBadge.label}
          </span>
        )}
        {/* Credibility label: ✅ Confirmed / 📰 Reported / 💬 Rumour */}
        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold tracking-wider border ${
          saga.credibilityLabel === 'Confirmed'
            ? 'bg-[#10B981]/10 text-foreground border-[#10B981]/20'
            : saga.credibilityLabel === 'Debunked'
            ? 'bg-[#EF4444]/10 text-foreground border-[#EF4444]/20'
            : 'bg-[#F59E0B]/10 text-foreground border-[#F59E0B]/20'
        }`}>
          {saga.credibilityLabel === 'Confirmed' ? '✅' : saga.credibilityLabel === 'Debunked' ? '❌' : '📰'} {saga.credibilityLabel ?? 'Reported'}
        </span>
      </div>

      {/* Player + move header */}
      <div>
        <h3 className="text-lg font-extrabold leading-tight">
          <button type="button" aria-haspopup="dialog" className="flex min-h-11 w-full items-center gap-3 rounded-xl text-left hover:underline focus-visible:outline-2">
            <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border bg-muted text-base">
              {saga.playerPhotoUrl && failedPhoto !== saga.playerPhotoUrl && /^(?:https:\/\/upload\.wikimedia\.org\/|\/[a-zA-Z0-9])/.test(saga.playerPhotoUrl) ? (
                <img src={saga.playerPhotoUrl} alt="" className="size-full object-cover object-top" onError={() => setFailedPhoto(saga.playerPhotoUrl ?? null)} />
              ) : saga.playerName.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}
            </span>
            <span className="min-w-0 break-words">{saga.playerName}<span className="sr-only"> transfer details</span></span>
          </button>
        </h3>
        <div className="my-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border bg-muted/40 py-3 text-center text-xs">
          <span className="flex min-w-0 flex-col items-center gap-2 px-1">
            <ClubLogo code={saga.fromClubCode} name={saga.fromClubName} size={32} />
            <span className="[overflow-wrap:anywhere]">{saga.fromClubName || '—'}</span>
          </span>
          <ArrowRight className="size-4" aria-label="to" />
          <span className="flex min-w-0 flex-col items-center gap-2 px-1 font-bold">
            <ClubLogo code={saga.toClubCode} name={saga.toClubName} size={32} />
            <span className="[overflow-wrap:anywhere]">{saga.toClubName || '—'}</span>
          </span>
        </div>
        {saga.feeReported && (
          <p className="mt-0.5 text-[10px] text-[#6B7280] dark:text-gray-400">
            Fee: <span className="font-semibold text-[#666] dark:text-gray-300">{saga.feeReported}</span>
          </p>
        )}
      </div>

      {/* Tier 1 corroboration */}
      <div className="mt-3 flex items-center gap-1.5">
        <BadgeCheck className="size-3.5 text-foreground" />
        <span className="text-xs font-semibold text-foreground">
          <span className="brutalist-number">{saga.tier1Count}</span> Tier 1 {saga.tier1Count === 1 ? 'source' : 'sources'}
        </span>
        <span className="text-[10px] text-[#6B7280] dark:text-gray-400">
          · {timeAgo(saga.firstReportedAt)}
        </span>
      </div>

      <TransferReactions sample={saga.social} />

      {/* Top Tier 1 source */}
      {topSrc && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 text-xs text-muted-foreground">
          <span className="min-w-0 break-words py-2">
            {topSrc.journalistName}
            {topSrc.outlet && topSrc.outlet !== topSrc.journalistName && <span> · {topSrc.outlet}</span>}
          </span>
          {topSrc.url?.startsWith('https://') && (
            <a href={topSrc.url} target="_blank" rel="noopener noreferrer" onClick={event => event.stopPropagation()}
              className="inline-flex min-h-11 items-center font-semibold text-foreground underline">
              Read report
            </a>
          )}
        </div>
      )}

      {/* ── FAN VOTING SECTION ──────────────────────────────────────────── */}
      <div className="mt-3 pt-3 border-t border-[#E0E0E0]/60 dark:border-white/5">
        <p className="text-sm font-bold text-card-foreground text-center mb-2">
          {saga.status === 'debunked' ? 'Would this have been a good signing?' : `Good move for ${saga.toClubName || 'the club'}?`}
        </p>

        <ReactionBar counts={[voteCounts.good,voteCounts.mixed,voteCounts.bad]}
          colors={['bg-orange-500','bg-amber-400','bg-sky-500']}
          className="my-2 h-2 overflow-hidden rounded-full bg-muted"/>
        <div className="flex gap-1.5">
          <button
            onClick={(e) => handleVote('good', e)}
            disabled={voting}
            aria-label={'Backing · '+voteCounts.good+' votes'}
            aria-pressed={userVote === 'good'}
            className={`min-h-11 flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
              userVote === 'good'
                ? 'bg-foreground text-background'
                : 'bg-[#10B981]/10 text-foreground hover:bg-[#10B981]/20'
            } disabled:opacity-50`}
          >
            <span><span className="block text-lg" aria-hidden>🔥</span>Backing <LiveCount value={voteCounts.good}/></span>
          </button>
          <button
            onClick={(e) => handleVote('mixed', e)}
            disabled={voting}
            aria-label={'Mixed · '+voteCounts.mixed+' votes'}
            aria-pressed={userVote === 'mixed'}
            className={`min-h-11 flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
              userVote === 'mixed'
                ? 'bg-foreground text-background'
                : 'bg-[#F59E0B]/10 text-foreground hover:bg-[#F59E0B]/20'
            } disabled:opacity-50`}
          >
            <span><span className="block text-lg" aria-hidden>😐</span>Mixed <LiveCount value={voteCounts.mixed}/></span>
          </button>
          <button
            onClick={(e) => handleVote('bad', e)}
            disabled={voting}
            aria-label={'Cooling · '+voteCounts.bad+' votes'}
            aria-pressed={userVote === 'bad'}
            className={`min-h-11 flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
              userVote === 'bad'
                ? 'bg-foreground text-background'
                : 'bg-[#EF4444]/10 text-foreground hover:bg-[#EF4444]/20'
            } disabled:opacity-50`}
          >
            <span><span className="block text-lg" aria-hidden>🧊</span>Cooling <LiveCount value={voteCounts.bad}/></span>
          </button>
        </div>

        {voteError && <p role="alert" className="text-xs mt-2">Vote unconfirmed. Please retry.</p>}
        {/* Confirmed vote totals */}
        {total > 0 && (
          <div className="mt-2.5 space-y-1.5">
            {/* Fan Pulse score + vote count */}
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-bold text-[#1A1A1A] dark:text-white">
                Fan vote
              </span>
              <span className="text-[#6B7280] dark:text-gray-400">
                Fan Pulse: <span className="font-bold" style={{ color: '#00A862' }}>{pulseScore}/10</span>
              </span>
              <span className="text-[#6B7280] dark:text-gray-400">
                <LiveCount value={total}/> {total === 1 ? 'vote' : 'votes'}
              </span>
            </div>
          </div>
        )}

        {/* Call to vote (before voting) */}
        {total === 0 && (
          <p className="text-xs text-center text-muted-foreground mt-1.5">
            Be the first to vote
          </p>
        )}

        {/* Share button — only shows after voting */}
        {total > 0 && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              setShowShareCard(true)
            }}
            className="w-full min-h-11 mt-2 py-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1.5 transition-colors"
            style={{
              background: 'rgba(0,168,98,0.1)',
              color: '#00A862',
            }}
          >
            <Share2 className="size-3" />
            Share result
          </button>
        )}
      </div>

      {/* Shareable card modal */}
      {showShareCard && (
        <ShareableTransferCard
          saga={{ ...saga, voteCounts }}
          onClose={() => setShowShareCard(false)}
        />
      )}
    </div>
  )
}

function timeAgo(iso: string): string {
  const d = new Date(iso)
  const diff = Date.now() - d.getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 30) return `${days}d ago`
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
