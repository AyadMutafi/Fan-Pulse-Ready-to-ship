'use client'
import { useEffect, useState } from 'react'
import ClubLogo from './common/ClubLogo'
import ShareableTransferCard from './ShareableTransferCard'
import { metricLines, type Snapshot } from '@/lib/transfer-pulse/metrics'
export type TransferSagaSummary = Snapshot

export function Evidence({ saga }: { saga: Snapshot }) {
  return (
    <div className="my-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
      {metricLines(saga).map((line) => (
        <p key={line}>{line}</p>
      ))}
      {saga.reports.map((r) => (
        <p key={r.id}>
          <a
            className="underline"
            href={r.url}
            target="_blank"
            rel="noreferrer"
          >
            {r.name} · {r.reportedAt}
          </a>{' '}
          · Verified {r.checkedAt}
        </p>
      ))}
    </div>
  )
}

export default function TransferPulseCard({
  saga,
  onClick,
  onUpdate,
}: {
  saga: Snapshot
  onClick: (s: Snapshot) => void
  onUpdate?: (s: Snapshot) => void
}) {
  const [current, setCurrent] = useState(saga)
  const [share, setShare] = useState<Snapshot | null>(null)
  const [pending, setPending] = useState(false),
    [error, setError] = useState('')
  const [choice, setChoice] = useState<string | null>(null)
  useEffect(() => {
    setCurrent(saga)
    setChoice(localStorage.getItem('transfer_vote_' + saga.id))
  }, [saga])
  async function vote(value: string) {
    setPending(true)
    setError('')
    try {
      let sessionId = localStorage.getItem('fan_session_id')
      if (!sessionId) {
        sessionId = crypto.randomUUID()
        localStorage.setItem('fan_session_id', sessionId)
      }
      const res = await fetch('/api/transfers/' + saga.id + '/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vote: value, sessionId }),
      })
      if (!res.ok) throw Error('Vote could not be confirmed')
      const data = await res.json()
      setCurrent(data.saga)
      onUpdate?.(data.saga)
      setChoice(data.userVote)
      localStorage.setItem('transfer_vote_' + saga.id, data.userVote)
    } catch {
      setError('Vote could not be confirmed.')
    } finally {
      setPending(false)
    }
  }
  return (
    <article className="rounded-2xl border p-4 dark:border-white/10">
      <button
        className="flex items-center gap-2 font-bold"
        onClick={() => onClick(current)}
      >
        <ClubLogo
          code={current.toClubCode}
          name={current.toClubName}
          size={24}
        />
        {current.playerName} → {current.toClubName}
      </button>
      <Evidence saga={current} />
      <div className="flex flex-wrap gap-3 text-sm">
        {['good', 'mixed', 'bad'].map((v) => (
          <button
            className="capitalize underline"
            key={v}
            aria-pressed={choice === v}
            disabled={pending}
            onClick={() => vote(v)}
          >
            {v}
          </button>
        ))}
        <button onClick={() => setShare(current)}>Share</button>
      </div>
      {error && <p role="alert">{error}</p>}
      {share && (
        <ShareableTransferCard saga={share} onClose={() => setShare(null)} />
      )}
    </article>
  )
}
