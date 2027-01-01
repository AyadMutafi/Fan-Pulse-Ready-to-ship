'use client'

import { useEffect, useState, useCallback } from 'react'
import { motion } from 'framer-motion'
import { ArrowLeftRight, RefreshCw, ShieldCheck } from 'lucide-react'
import TransferPulseCard, { type TransferSagaSummary } from '@/components/TransferPulseCard'
import TransferSagaDetail from '@/components/TransferSagaDetail'
import { QuickPoll } from '../QuickPoll'
import { recentReports } from '@/lib/transfer-pulse/reviewed-reports'
import { verifiedSample } from '@/components/TransferReactions'

type StatusFilter = 'active' | 'completed' | 'debunked' | 'all'
type SortKey = 'recent' | 'votes' | 'posts'

const STATUS_PILLS: { id: StatusFilter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'debunked', label: 'Debunked' },
  { id: 'all', label: 'All' },
]

const SORT_OPTIONS: { id: SortKey; label: string }[] = [
  { id: 'votes', label: 'Most votes' },
  { id: 'recent', label: 'Recent' },
  { id: 'posts', label: 'Most posts' },
]

async function fetchReports(status: StatusFilter, signal: AbortSignal): Promise<TransferSagaSummary[]> {
  const response = await fetch(`/api/transfers?status=${status}`, {
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  })
  if (!response.ok) throw new Error('Unavailable')
  const result = await response.json()
  if (!Array.isArray(result.sagas)) throw new Error('Missing reports')
  return result.sagas
}

export default function TransfersTab() {
  const [now, setNow] = useState(0)
  useEffect(() => {
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const [sagas, setSagas] = useState<TransferSagaSummary[]>([])
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active')
  const reports = recentReports(statusFilter, now)
  const [sortKey, setSortKey] = useState<SortKey>('recent')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshProgress, setRefreshProgress] = useState<string>('')
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<TransferSagaSummary | null>(null)
  const [lastRefreshAt, setLastRefreshAt] = useState<Date | null>(null)
  const [retryAfter, setRetryAfter] = useState(0) // seconds remaining for rate-limit cooldown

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
    setRefreshProgress('Checking for transfer updates…')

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
      const json = await res.json()
      if (json.error || !Array.isArray(json.sagas)) throw new Error('Refresh unavailable')
      setSagas(await fetchReports(statusFilter, controller.signal))
      setLastRefreshAt(new Date())
      setRefreshProgress('Checked for new reports.')
    } catch (e) {
      const msg = String(e)
      if (msg.includes('abort') || msg.includes('timeout') || msg.includes('Timeout')) {
        setError('Refresh timed out — the server may still be scanning. Try again in 30s.')
      } else if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
        setError('Network error — check your connection and try again.')
      } else {
        setError('Transfer refresh is temporarily unavailable. Try again later.')
      }
      setRefreshProgress('')
    } finally {
      clearTimeout(timeoutId)
      setRefreshing(false)
      // Clear progress text after 8 seconds
      setTimeout(() => setRefreshProgress(''), 8000)
    }
  }, [statusFilter])

  // Countdown timer for rate-limit cooldown
  useEffect(() => {
    if (retryAfter <= 0) return
    const t = setTimeout(() => setRetryAfter((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [retryAfter])

  useEffect(() => {
    const controller = new AbortController()
    fetchReports(statusFilter, controller.signal)
      .then(rows => { if (!controller.signal.aborted) setSagas(rows) })
      .catch(() => { if (!controller.signal.aborted) setError('Live transfer votes are temporarily unavailable.') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [statusFilter])

  const postCounts = new Map(sagas.map(s => [s.id, verifiedSample(s.social)?.k]))
  const hasPosts = sagas.some(s => postCounts.get(s.id) !== undefined)
  const activeSort = !hasPosts && sortKey === 'posts' ? 'recent' : sortKey
  const sorted = [...sagas].sort((a, b) => {
    const recent = Date.parse(b.firstReportedAt) - Date.parse(a.firstReportedAt)
    if (activeSort === 'votes') return (b.voteCounts?.total ?? 0) - (a.voteCounts?.total ?? 0) || recent
    if (activeSort === 'posts') return (postCounts.get(b.id) ?? -1) - (postCounts.get(a.id) ?? -1) || recent
    return recent
  })

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex items-center justify-center size-8 rounded-lg" style={{ background: '#073e2d', boxShadow: '0 2px 8px rgba(0,168,98,0.2)' }}>
              <ArrowLeftRight className="size-4 text-white" />
            </div>
            <h1 className="text-xl font-extrabold text-[#1A1A1A] dark:text-white">
              Transfer Pulse
            </h1>
          </div>
          <p className="mt-1 text-xs text-[#666] dark:text-gray-400">
            Transfer reports and club discussions. Check the date and source of each report.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <button
            onClick={deepRefresh}
            disabled={loading || refreshing || retryAfter > 0}
            title={retryAfter > 0 ? `Rate limited — wait ${retryAfter}s` : 'Scan Tier 1 journalists for fresh transfer rumors'}
            className="min-h-11 shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white shadow-md transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            style={{ background: '#073e2d', boxShadow: '0 2px 8px rgba(0,168,98,0.2)' }}
          >
            <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Scanning…' : retryAfter > 0 ? `Wait ${retryAfter}s` : 'Refresh'}
          </button>
          {lastRefreshAt && !refreshing && !refreshProgress && (
            <span className="text-[10px] text-[#9CA3AF] dark:text-gray-500">
              Last refresh: {lastRefreshAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>
      </div>

      {/* Refresh progress / result banner */}
      {refreshProgress && (
        <div className={`rounded-xl p-3 flex items-start gap-2.5 border ${
          refreshing
            ? 'bg-[#6C2BD9]/5 border-[#6C2BD9]/20'
            : 'bg-[#10B981]/5 border-[#10B981]/20'
        }`}>
          <RefreshCw className={`size-4 shrink-0 mt-0.5 ${
            refreshing ? 'animate-spin' : ''
          }`} style={{ color: '#00A862' }} />
          <p className="text-[11px] text-[#666] dark:text-gray-300 leading-relaxed">
            {refreshProgress}
          </p>
        </div>
      )}

      {/* Explain the scope of the reports. */}
      <div className="rounded-xl bg-[#FF6B35]/5 border border-[#FF6B35]/15 p-3 flex items-start gap-2.5">
        <ShieldCheck className="size-4 shrink-0 text-[#FF6B35] mt-0.5" />
        <p className="text-[11px] text-[#666] dark:text-gray-400 leading-relaxed">
          A reported move can fall through. Check the linked source for confirmation before treating it as a signing.
        </p>
      </div>

      {/* Filter pills + sort */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-[#F0F0F0] dark:bg-white/5">
          {STATUS_PILLS.map((p) => (
            <button
              key={p.id}
              disabled={refreshing}
              onClick={() => {
                if (statusFilter === p.id) return
                setError(null)
                setLoading(true)
                setSagas([])
                setStatusFilter(p.id)
              }}
              className={`min-h-11 min-w-11 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                statusFilter === p.id
                  ? 'bg-white dark:bg-[#2D2D2D] text-emerald-800 dark:text-emerald-300 shadow-sm'
                  : 'text-[#666] dark:text-gray-400 hover:text-[#666] dark:hover:text-gray-300'
              }`}
              aria-pressed={statusFilter === p.id}
            >
              {p.label}
            </button>
          ))}
        </div>
        {sagas.length > 1 && <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-lg bg-[#F0F0F0] dark:bg-white/5">
          {SORT_OPTIONS.filter(s => s.id !== 'posts' || hasPosts).map((s) => (
            <button
              key={s.id}
              onClick={() => setSortKey(s.id)}
              className={`min-h-11 min-w-11 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                activeSort === s.id
                  ? 'bg-white dark:bg-[#2D2D2D] text-emerald-800 dark:text-emerald-300 shadow-sm'
                  : 'text-[#666] dark:text-gray-400 hover:text-[#666] dark:hover:text-gray-300'
              }`}
              aria-pressed={activeSort === s.id}
            >
              {s.label}
            </button>
          ))}
        </div>}
      </div>

      {reports.length > 0 && (
        <section aria-label="Winter transfer reports">
          <h2 className="font-bold">Winter window · Source reports</h2>
          <p className="mb-3 text-xs text-muted-foreground">Reviewed articles from the past 21 days. FanPulse tiers describe the source, not the likelihood of a move.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {reports.map(report => (
              <article key={report.url} className="rounded-2xl border bg-card p-3"><a href={report.url} target="_blank" rel="noopener noreferrer"
                className="flex flex-col rounded-2xl border bg-card p-4 hover:border-emerald-500 focus-visible:outline-emerald-600">
                <span className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="rounded-md bg-emerald-500/10 px-2 py-1 font-bold text-emerald-800 dark:text-emerald-300">Tier {report.tier}</span>
                  <time dateTime={report.date}>{new Date(report.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</time>
                </span>
                <h3 className="mb-1 mt-3 font-bold">{report.title}</h3>
                <p className="mb-4 text-sm text-muted-foreground">{report.summary}</p>
                <span className="mt-auto text-xs font-semibold underline">{report.source} ↗</span>
              </a><QuickPoll kind="report" target={report.url}/></article>
            ))}
          </div>
        </section>
      )}

      {sagas.length > 0 && <h2 className="font-bold">Community votes</h2>}
      {/* Published reports already fill the section. Removing six skeletons
          below them when the saga feed resolves moves the next anchor. */}
      {loading && reports.length > 0 ? (
        <span role="status" className="sr-only">Loading community votes…</span>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-56 rounded-2xl bg-[#F0F0F0] dark:bg-white/5 skeleton-shimmer" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/20 p-4 text-sm text-[#EF4444]">
          {error}
        </div>
      ) : sorted.length === 0 ? (
        !reports.length && <EmptyState statusFilter={statusFilter} />
      ) : (
        <motion.div layout className="space-y-4">
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
          >
          {sorted.map((saga) => (
            <TransferPulseCard key={saga.id + ':' + JSON.stringify(saga.voteCounts)} saga={saga} onClick={setSelected} />
          ))}
          </div>
        </motion.div>
      )}

      {/* Detail modal */}
      <TransferSagaDetail saga={selected} onClose={() => setSelected(null)} />
    </div>
  )
}

function EmptyState({ statusFilter }: { statusFilter: StatusFilter }) {
  const isDebunked = statusFilter === 'debunked'
  return (
    <div className="rounded-2xl border border-dashed border-[#E0E0E0] dark:border-white/10 p-8 text-center">
      <div className="mx-auto size-12 rounded-full bg-[#F0F0F0] dark:bg-white/5 flex items-center justify-center mb-3">
        <ShieldCheck className="size-6 text-[#666] dark:text-gray-400" />
      </div>
      <h3 className="text-sm font-bold text-[#1A1A1A] dark:text-white">
        {isDebunked ? 'No debunked rumors archived yet' : statusFilter==='completed'?'No confirmed moves yet':'No transfer rumors verified yet'}
      </h3>
      <p className="mt-1.5 text-xs text-[#666] dark:text-gray-400 max-w-sm mx-auto leading-relaxed">
        Reports appear after we check the original source. <a href="#home" className="inline-flex items-center min-h-11 underline">Explore matchday discussions</a>
      </p>
    </div>
  )
}
