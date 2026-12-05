'use client'
import { useState } from 'react'
import { fromTransferSaga } from '@/lib/player-card-data'
import { type Snapshot } from '@/lib/transfer-pulse/metrics'
import ShareableTransferCard from './ShareableTransferCard'
import { Evidence } from './TransferPulseCard'
export default function TransferCollectible({
  saga,
  onView,
}: {
  saga: Snapshot
  onView?: (id: string) => void
}) {
  const [share, setShare] = useState(false)
  const { tier, score } = fromTransferSaga(saga)
  return (
    <article className="rounded-xl border-l-4 border-emerald-600 bg-slate-50 p-3 dark:bg-slate-900">
      <h3 className="font-bold">
        {saga.playerName} · {saga.toClubName}
      </h3>
      {score !== null && (
        <p>
          Fan sentiment {score.toFixed(1)}/100 · {tier}
        </p>
      )}
      <details
        onToggle={(e) => {
          if (e.currentTarget.open) onView?.('transfer:' + saga.id)
        }}
      >
        <summary>Evidence</summary>
        <Evidence saga={saga} />
      </details>
      {score === null && (
        <p className="text-xs">
          {saga.social.d === 0
            ? '0 posts · Awaiting fan reactions'
            : saga.social.d === null
              ? 'Fan post collection unavailable'
              : 'Awaiting classified fan reactions'}
        </p>
      )}
      <button className="text-sm underline" onClick={() => setShare(true)}>
        Share snapshot
      </button>
      {share && (
        <ShareableTransferCard saga={saga} onClose={() => setShare(false)} />
      )}
    </article>
  )
}
