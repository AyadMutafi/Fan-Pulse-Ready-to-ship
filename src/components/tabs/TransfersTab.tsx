'use client'

import { useEffect, useState, useCallback } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeftRight,
  RefreshCw,
  ShieldCheck,
  Zap,
  TrendingUp,
} from 'lucide-react'
import TransferPulseCard, {
  type TransferSagaSummary,
} from '@/components/TransferPulseCard'
import TransferSagaDetail from '@/components/TransferSagaDetail'
import TransferCollectible from '@/components/TransferCollectible'
import { useCardCollection } from '@/hooks/use-card-collection'

type StatusFilter = 'active' | 'completed' | 'debunked' | 'all'

const STATUS_PILLS: { id: StatusFilter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'debunked', label: 'Debunked' },
  { id: 'all', label: 'All' },
]

export default function TransfersTab() {
  const [sagas, setSagas] = useState<TransferSagaSummary[]>([])
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshProgress, setRefreshProgress] = useState<string>('')
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<TransferSagaSummary | null>(null)
  const [retryAfter, setRetryAfter] = useState(0) // seconds remaining for rate-limit cooldown

  const load = useCallback(async (status: StatusFilter) => {
    setLoading(true)
    setError(null)
    try {
      // Always pass the status param explicitly. The API treats 'all' as
      // "return every saga regardless of status" — see /api/transfers/route.ts.
      const res = await fetch(`/api/transfers?status=${status}`, {
        cache: 'no-store',
      })
      // Defensive: never call res.json() on a non-OK or non-JSON response.
      // If the platform edge serves an HTML error page (deploy-failed page,
      // 500 from infrastructure, etc.), res.json() would throw a confusing
      // SyntaxError. Drain the body as text and surface a clear message.
      if (!res.ok) {
        // Drain body so the connection can be reused, then throw a clear status.
        await res.text().catch(() => {})
        throw new Error(`API returned ${res.status}`)
      }
      // Verify content-type is JSON before parsing. If the platform returns
      // HTML with a 200 status (rare but possible during deploys), this
      // prevents the SyntaxError.
      const ct = res.headers.get('content-type') || ''
      if (!ct.includes('application/json')) {
        const body = await res.text().catch(() => '')
        throw new Error(
          `Expected JSON, got ${ct || 'unknown'} (${body.slice(0, 60) || 'empty body'})`,
        )
      }
      const json = await res.json()
      setSagas(json.sagas || [])
    } catch (e) {
      setError(String(e).slice(0, 120))
    } finally {
      setLoading(false)
    }
  }, [])

  /**
   * Deep refresh — calls /api/transfers/refresh which triggers feed-scan
   * (scans Romano/Ornstein/DiMarzio/Plettenberg for recent posts via Z.ai
   * web_search) + discovery + ingest. Returns the freshly refreshed sagas.
   * Shows live progress text so the user knows it's working.
   */
  const deepRefresh = useCallback(async () => {
    setRefreshing(true)
    setError(null)
    setRetryAfter(0)
    setRefreshProgress(
      'Scanning Tier 1 journalists (Romano, Ornstein, Di Marzio, Plettenberg)…',
    )

    // 90s timeout — feed-scan + ingest can legitimately take 30-60s
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 90_000)

    try {
      const res = await fetch('/api/transfers/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
      })
      if (!res.ok) {
        // Drain body before throwing so the connection can be reused.
        // Defensive: don't call res.json() on a non-OK response — the
        // platform edge may serve HTML for 429/500/etc.
        await res.text().catch(() => {})
        if (res.status === 429) {
          // Parse Retry-After header or default to 30s
          const retrySecs = parseInt(res.headers.get('retry-after') || '30', 10)
          setRetryAfter(retrySecs)
          throw new Error(`Rate limited — try again in ${retrySecs}s`)
        }
        throw new Error(`API returned ${res.status}`)
      }
      // Defensive: verify content-type before parsing. If the platform
      // returns HTML with a 200 status, this prevents a SyntaxError.
      const ct = res.headers.get('content-type') || ''
      if (!ct.includes('application/json')) {
        const body = await res.text().catch(() => '')
        throw new Error(
          `Expected JSON, got ${ct || 'unknown'} (${body.slice(0, 60) || 'empty body'})`,
        )
      }
      const json = await res.json()
      setRefreshProgress(
        (json.ok ? 'Completed' : 'Partial coverage') +
          ' · ' +
          (json.log || []).join(' · '),
      )
      await load(statusFilter)
    } catch (e) {
      const msg = String(e)
      if (
        msg.includes('abort') ||
        msg.includes('timeout') ||
        msg.includes('Timeout')
      ) {
        setError(
          'Refresh timed out — the server may still be scanning. Try again in 30s.',
        )
      } else if (
        msg.includes('Failed to fetch') ||
        msg.includes('NetworkError')
      ) {
        setError('Network error — check your connection and try again.')
      } else {
        setError(msg.slice(0, 160))
      }
      setRefreshProgress('')
    } finally {
      clearTimeout(timeoutId)
      setRefreshing(false)
      // Clear progress text after 8 seconds
      setTimeout(() => setRefreshProgress(''), 8000)
    }
  }, [statusFilter, load])

  // Countdown timer for rate-limit cooldown
  useEffect(() => {
    if (retryAfter <= 0) return
    const t = setTimeout(() => setRetryAfter((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [retryAfter])

  useEffect(() => {
    load(statusFilter)
  }, [statusFilter, load])

  const sorted = sagas
  const { markSeen: markCardSeen } = useCardCollection()

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <div
              className="flex items-center justify-center size-8 rounded-lg"
              style={{
                background: '#00A862',
                boxShadow: '0 2px 8px rgba(0,168,98,0.2)',
              }}
            >
              <ArrowLeftRight className="size-4 text-white" />
            </div>
            <h2 className="text-xl font-extrabold text-[#1A1A1A] dark:text-white">
              Transfer Pulse
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#666] dark:text-gray-400">
            Fan sentiment around transfer rumors · pre-season bridge to EPL
            kickoff
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <button
            onClick={deepRefresh}
            disabled={refreshing || retryAfter > 0}
            title={
              retryAfter > 0
                ? `Rate limited — wait ${retryAfter}s`
                : 'Scan Tier 1 journalists for fresh transfer rumors'
            }
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white shadow-md transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            style={{
              background: '#00A862',
              boxShadow: '0 2px 8px rgba(0,168,98,0.2)',
            }}
          >
            <RefreshCw
              className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`}
            />
            {refreshing
              ? 'Scanning…'
              : retryAfter > 0
                ? `Wait ${retryAfter}s`
                : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Refresh progress / result banner */}
      {refreshProgress && (
        <div
          className={`rounded-xl p-3 flex items-start gap-2.5 border ${
            refreshing
              ? 'bg-[#6C2BD9]/5 border-[#6C2BD9]/20'
              : 'bg-[#10B981]/5 border-[#10B981]/20'
          }`}
        >
          <RefreshCw
            className={`size-4 shrink-0 mt-0.5 ${
              refreshing ? 'animate-spin' : ''
            }`}
            style={{ color: '#00A862' }}
          />
          <p className="text-[11px] text-[#666] dark:text-gray-300 leading-relaxed">
            {refreshProgress}
          </p>
        </div>
      )}

      {!loading && !error && <p>{sagas.length} verified sagas shown</p>}
      {/* Filter pills + sort */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#F0F0F0] dark:bg-white/5">
          {STATUS_PILLS.map((p) => (
            <button
              key={p.id}
              onClick={() => setStatusFilter(p.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                statusFilter === p.id
                  ? 'bg-white dark:bg-[#2D2D2D] shadow-sm'
                  : 'text-[#6B7280] dark:text-gray-400 hover:text-[#666] dark:hover:text-gray-300'
              }`}
              style={statusFilter === p.id ? { color: '#00A862' } : {}}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[...Array(6)].map((_, i) => (
            <div
              key={i}
              className="h-56 rounded-2xl bg-[#F0F0F0] dark:bg-white/5 skeleton-shimmer"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/20 p-4 text-sm text-[#EF4444]">
          Failed to load transfer sagas: {error}
        </div>
      ) : sorted.length === 0 ? (
        <EmptyState statusFilter={statusFilter} />
      ) : (
        <motion.div layout className="space-y-4">
          {/* Transfer target cards — horizontal scroll of collectible cards */}
          {sorted.length > 0 && (
            <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none -mx-1 px-1">
              {sorted.map((saga) => (
                <div key={`card-${saga.id}`} className="shrink-0">
                  <TransferCollectible saga={saga} onView={markCardSeen} />
                </div>
              ))}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {sorted.map((saga) => (
              <TransferPulseCard
                key={saga.id}
                saga={saga}
                onClick={setSelected}
                onUpdate={(updated) =>
                  setSagas((rows) =>
                    rows.map((row) => (row.id === updated.id ? updated : row)),
                  )
                }
              />
            ))}
          </div>
        </motion.div>
      )}

      {/* Detail modal */}
      <TransferSagaDetail saga={selected} onClose={() => setSelected(null)} />
    </div>
  )
}

function MiniStat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: string
}) {
  return (
    <div className="rounded-xl bg-white dark:bg-[#2D2D2D] border border-[#E0E0E0] dark:border-white/10 p-2.5 flex items-center gap-2">
      <div className="size-7 rounded-lg bg-[#6C2BD9]/10 dark:bg-[#8B5CF6]/10 flex items-center justify-center">
        {icon}
      </div>
      <div>
        <div className="text-sm font-extrabold text-[#1A1A1A] dark:text-white leading-none">
          {value}
        </div>
        <div className="text-[11px] uppercase tracking-wider text-[#6B7280] dark:text-gray-400 mt-0.5">
          {label}
        </div>
      </div>
    </div>
  )
}

function EmptyState({ statusFilter }: { statusFilter: StatusFilter }) {
  const isDebunked = statusFilter === 'debunked'
  return (
    <div className="rounded-2xl border border-dashed border-[#E0E0E0] dark:border-white/10 p-8 text-center">
      <div className="mx-auto size-12 rounded-full bg-[#F0F0F0] dark:bg-white/5 flex items-center justify-center mb-3">
        <ShieldCheck className="size-6 text-[#6B7280] dark:text-gray-400" />
      </div>
      <h3 className="text-sm font-bold text-[#1A1A1A] dark:text-white">
        {isDebunked
          ? 'No debunked rumors archived yet'
          : 'No transfer rumors verified yet'}
      </h3>
      <p className="mt-1.5 text-xs text-[#666] dark:text-gray-400 max-w-sm mx-auto leading-relaxed">
        Rumors only appear here when a Tier 1 journalist reports them. The
        discovery pipeline runs automatically once the live data feed is
        configured — we never show fabricated or templated rumors.
      </p>
    </div>
  )
}
