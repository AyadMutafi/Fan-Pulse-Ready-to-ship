'use client'

import { matchDiscussion } from '@/lib/epl-discussions'
import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { MessageCircle, ChevronDown, RefreshCw, ExternalLink, Inbox } from 'lucide-react'

// ── Types ────────────────────────────────────────────────────────────────────

interface FanTalkPost {
  id: string
  platform: string // 'twitter' | 'reddit' | 'instagram' | 'youtube' | 'facebook' | 'tiktok' | 'web'
  author: string
  content: string
  topQuote: string | null
  sentimentScore: number
  sentimentLabel: 'positive' | 'neutral' | 'negative'
  postedAt: string
  timeLabel: string
  url: string
}

interface FanTalkData {
  posts: FanTalkPost[]
  sentimentSplit: { positive: number; neutral: number; negative: number }
  totalPosts: number
  monitorLabel: string | null
  lastUpdated: string | null
  freshnessLabel: string | null
  /** True if the API attempted a live SDK fetch for this request. */
  liveFetchAttempted?: boolean
  /** Human-readable error if the live fetch failed or returned nothing. */
  liveFetchError?: string | null
}

interface FanTalkPanelProps {
  teamCodes: string[]
  kickoff?: string
  /** The Match.id this panel belongs to. When provided, the API scopes posts
   *  to THIS match only — preventing posts from a different match (that
   *  shares a team code) from bleeding in. */
  matchId?: string
}

// ── Platform icons ───────────────────────────────────────────────────────────

function PlatformIcon({ platform }: { platform: string }) {
  if (platform === 'reddit') {
    return (
      <span className="inline-flex items-center justify-center size-4 rounded-full bg-[#FF4500] text-white text-[11px] font-bold shrink-0" title="Reddit">
        r
      </span>
    )
  }
  if (platform === 'twitter') {
    return (
      <span className="inline-flex items-center justify-center size-4 rounded-full bg-black text-white text-[11px] font-bold shrink-0" title="X (Twitter)">
        𝕏
      </span>
    )
  }
  if (platform === 'instagram') {
    return (
      <span className="inline-flex items-center justify-center size-4 rounded-full bg-gradient-to-br from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white text-[11px] font-bold shrink-0" title="Instagram">
        IG
      </span>
    )
  }
  if (platform === 'youtube') {
    return (
      <span className="inline-flex items-center justify-center size-4 rounded-full bg-[#FF0000] text-white text-[11px] font-bold shrink-0" title="YouTube">
        YT
      </span>
    )
  }
  if (platform === 'facebook') {
    return (
      <span className="inline-flex items-center justify-center size-4 rounded-full bg-[#1877F2] text-white text-[11px] font-bold shrink-0" title="Facebook">
        f
      </span>
    )
  }
  if (platform === 'tiktok') {
    return (
      <span className="inline-flex items-center justify-center size-4 rounded-full bg-black text-white text-[11px] font-bold shrink-0" title="TikTok">
        TT
      </span>
    )
  }
  // web (news sites)
  return (
    <span className="inline-flex items-center justify-center size-4 rounded-full bg-[#6C2BD9] text-white text-[11px] font-bold shrink-0" title="News / Web">
      📰
    </span>
  )
}

function SentimentBadge({ label, score }: { label: string; score: number }) {
  const config = {
    positive: { emoji: '😊', bg: 'bg-[#10B981]/10', text: 'text-[#10B981]' },
    neutral: { emoji: '😐', bg: 'bg-[#FF6B35]/10', text: 'text-[#FF6B35]' },
    negative: { emoji: '😡', bg: 'bg-[#EF4444]/10', text: 'text-[#EF4444]' },
  }[label] || { emoji: '😐', bg: 'bg-[#FF6B35]/10', text: 'text-[#FF6B35]' }

  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold ${config.bg} ${config.text}`}>
      {config.emoji} {score}
    </span>
  )
}

// ── Main Component ───────────────────────────────────────────────────────────

export function FanTalkPanel({ teamCodes, kickoff, matchId }: FanTalkPanelProps) {
  const [expanded, setExpanded] = useState(false)
  const [tab, setTab] = useState<'popular' | 'latest'>('popular')
  const [data, setData] = useState<FanTalkData | null>(null)
  const [loading, setLoading] = useState(false)

  const teamCodesParam = teamCodes.join(',')

  const [attempt, refresh] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!expanded) return
    const controller = new AbortController()
    const params = new URLSearchParams({ teamCodes: teamCodesParam, tab })
    if (matchId) params.set('matchId', matchId)
    async function load() {
      setLoading(true)
      setFailed(false)
      setData(null)
      try {
        const res = await fetch(`/api/fan-talk?${params}`, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(55000)]),
        })
        if (!res.ok) throw new Error('Unavailable')
        const json = await res.json()
        if (!Array.isArray(json.posts)) throw new Error('Missing posts')
        if (!controller.signal.aborted) setData(json)
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    load()
    return () => controller.abort()
  }, [expanded, teamCodesParam, tab, matchId, attempt])

  const discussion = kickoff && matchDiscussion(kickoff, teamCodes[0], teamCodes[1])
  const unavailable = failed || Boolean(data?.liveFetchError && data.liveFetchError !== 'No posts found')
  const hasData = Boolean(data && data.posts.length > 0)
  const totalPosts = data?.totalPosts ?? 0
  const split = data?.sentimentSplit

  return (
    <div className="mt-2.5">
      {/* Toggle button */}
      <button
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="min-h-11 w-full flex items-center justify-between gap-2 rounded-lg border border-[#E0E0E0]/50 dark:border-white/10 bg-[#F8F9FA] dark:bg-[#2D2D2D] px-3 py-2 transition-colors hover:bg-[#F0F1F2] dark:hover:bg-[#333] group focus-visible:ring-2 focus-visible:ring-[#6C2BD9] focus-visible:ring-offset-2"
      >
        <span className="flex items-center gap-1.5">
          <MessageCircle className="size-3.5 text-[#6C2BD9] dark:text-[#8B5CF6]" />
          <span className="text-xs font-bold uppercase tracking-wide text-[#666] dark:text-[#CCCCCC]">
            What Fans Are Saying
          </span>
          {hasData && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/10 px-1.5 py-0.5 text-[11px] font-bold text-[#10B981]">
              <span className="size-1 rounded-full bg-[#10B981]" />
              {totalPosts} {totalPosts === 1 ? 'post' : 'posts'}
            </span>
          )}
        </span>
        <ChevronDown
          className={`size-3.5 text-[#6B7280] dark:text-gray-400 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
        />
      </button>

      {/* Expanded panel */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-2 rounded-lg border border-[#E0E0E0]/50 dark:border-white/10 bg-white dark:bg-[#1F1F1F] p-3">
              {discussion && (
                <div className="mb-3 border-l-2 border-emerald-500 pl-3">
                  <p className="text-sm leading-relaxed">{discussion.summary}</p>
                  <a className="mt-1 inline-flex items-center gap-1 text-xs font-semibold underline"
                    href={discussion.url} target="_blank" rel="noopener noreferrer">
                    Discussion summary · {discussion.source} <ExternalLink aria-hidden className="size-3" />
                  </a>
                </div>
              )}
              {/* Tabs + refresh */}
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex gap-1">
                  {(['popular', 'latest'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setTab(t)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-all focus-visible:ring-2 focus-visible:ring-[#6C2BD9] focus-visible:ring-offset-2 ${
                        tab === t
                          ? 'bg-[#6C2BD9] text-white'
                          : 'bg-[#F8F9FA] dark:bg-[#2D2D2D] text-[#666] dark:text-[#CCCCCC]'
                      }`}
                    >
                      {t === 'popular' ? 'Highlights' : '⏱ Latest'}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => refresh(v => v + 1)}
                  disabled={loading}
                  aria-label="Refresh fan posts"
                  className="text-[#6B7280] dark:text-gray-400 hover:text-[#6C2BD9] dark:hover:text-[#8B5CF6] rounded focus-visible:ring-2 focus-visible:ring-[#6C2BD9] focus-visible:ring-offset-2 transition-colors disabled:opacity-40"
                  title="Refresh"
                >
                  <RefreshCw className={`size-3 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {/* Loading state */}
              {loading && discussion && <p role="status" className="text-xs text-muted-foreground">Checking for additional posts…</p>}
              {loading && !discussion && !data && (
                <div className="space-y-2">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-12 rounded-md bg-[#F8F9FA] dark:bg-[#2D2D2D] skeleton-shimmer"
                    />
                  ))}
                </div>
              )}

              {/* Unified empty / error state — honest, NO fabricated content */}
              {!loading && !hasData && discussion && (
                <p role="status" className="text-xs text-muted-foreground">
                  {unavailable ? (
                    <>
                      Couldn&apos;t load additional posts right now.{' '}
                      <button
                        type="button"
                        onClick={() => refresh(v => v + 1)}
                        className="font-semibold underline hover:text-foreground"
                      >
                        Retry
                      </button>
                    </>
                  ) : (
                    'No additional linked posts for this match yet.'
                  )}
                </p>
              )}
              {!loading && !hasData && !discussion && (
                <div role="status" className="text-center py-5 px-3 space-y-1.5">
                  <div className="inline-flex items-center justify-center size-9 rounded-full bg-[#F8F9FA] dark:bg-[#2D2D2D] mb-0.5">
                    <Inbox className="size-4 text-[#6B7280] dark:text-gray-400" aria-hidden="true" />
                  </div>
                  <p className="text-xs font-semibold text-[#444] dark:text-[#DDD]">
                    {unavailable ? 'Couldn\u2019t load linked posts right now.' : 'No linked fan posts for this match yet.'}
                  </p>
                  {unavailable ? (
                    <button
                      type="button"
                      onClick={() => refresh(v => v + 1)}
                      className="inline-flex min-h-9 items-center justify-center rounded-lg border px-3 text-xs font-semibold hover:bg-muted"
                    >
                      Retry
                    </button>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      Use Rate the players above to add your match verdict.
                    </p>
                  )}
                </div>
              )}

              {/* Posts list */}
              {hasData && (
                <div className="space-y-2 max-h-64 overflow-y-auto scrollbar-thin pr-1">
                  {data!.posts.map((post) => (
                    <div
                      key={post.id}
                      className="rounded-md border border-[#E0E0E0]/40 dark:border-white/5 bg-[#FAFAFA] dark:bg-[#262626] p-2"
                    >
                      <div className="flex items-center justify-between gap-1.5 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <PlatformIcon platform={post.platform} />
                          <span className="text-[11px] font-semibold text-[#666] dark:text-[#CCCCCC] truncate">
                            {post.author}
                          </span>
                          <span className="text-[11px] text-[#6B7280] dark:text-gray-400 shrink-0">
                            · {post.timeLabel}
                          </span>
                        </div>
                        <SentimentBadge label={post.sentimentLabel} score={post.sentimentScore} />
                      </div>
                      <p className="text-[11px] leading-relaxed text-[#444] dark:text-[#DDD] line-clamp-3">
                        {post.content}
                      </p>
                      {post.url?.startsWith('https://') && (
                        <a
                          href={post.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 mt-1 text-[11px] font-semibold text-[#6C2BD9] dark:text-[#8B5CF6] hover:underline rounded focus-visible:ring-2 focus-visible:ring-[#6C2BD9] focus-visible:ring-offset-2"
                        >
                          <ExternalLink className="size-2.5" /> Source
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Sentiment distribution bar */}
              {hasData && split && totalPosts > 0 && (
                <div className="mt-2.5 pt-2.5 border-t border-[#E0E0E0]/40 dark:border-white/5">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-[#6B7280] dark:text-gray-400">
                      Fan Sentiment Split
                    </span>
                    <span className="text-[11px] text-[#6B7280] dark:text-gray-400">
                      {totalPosts} {totalPosts === 1 ? 'post' : 'posts'}
                    </span>
                  </div>
                  <div className="flex h-2 rounded-full overflow-hidden gap-0.5">
                    <div
                      className="bg-[#10B981]"
                      style={{ width: `${split.positive}%` }}
                      title={`${split.positive}% positive`}
                    />
                    <div
                      className="bg-[#FF6B35]"
                      style={{ width: `${split.neutral}%` }}
                      title={`${split.neutral}% neutral`}
                    />
                    <div
                      className="bg-[#EF4444]"
                      style={{ width: `${split.negative}%` }}
                      title={`${split.negative}% negative`}
                    />
                  </div>
                  <div className="flex items-center justify-between mt-1 text-[11px] font-semibold">
                    <span className="text-[#10B981]">😊 {split.positive}%</span>
                    <span className="text-[#FF6B35]">😐 {split.neutral}%</span>
                    <span className="text-[#EF4444]">😡 {split.negative}%</span>
                  </div>
                </div>
              )}

              {/* Freshness footer */}
              {hasData && data?.freshnessLabel && (
                <div className="mt-2 flex items-center justify-center gap-1">
                  <span className="size-1 rounded-full bg-[#10B981]" />
                  <span className="text-[11px] text-[#6B7280] dark:text-gray-400">
                    Updated {data.freshnessLabel}
                    {data.monitorLabel ? ` · ${data.monitorLabel}` : ''}
                  </span>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
