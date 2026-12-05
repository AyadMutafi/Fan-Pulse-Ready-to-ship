'use client'
import { useState } from 'react'
import { shareLines, type Snapshot } from '@/lib/transfer-pulse/metrics'
import { shareImage } from '@/lib/transfer-pulse/share'
export default function ShareableTransferCard({
  saga,
  onClose,
}: {
  saga: Snapshot
  onClose?: () => void
}) {
  const [status, setStatus] = useState('')
  const text = shareLines(saga).join('\n'),
    image =
      'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(shareImage(saga))
  async function share() {
    try {
      if (navigator.share)
        await navigator.share({ title: 'Fan Pulse · ' + saga.playerName, text })
      else {
        await navigator.clipboard.writeText(text)
        setStatus('Copied')
      }
    } catch {
      setStatus('Share dismissed or unavailable')
    }
  }
  return (
    <div
      role="dialog"
      aria-label="Share transfer snapshot"
      className="fixed inset-0 z-[100] grid place-items-center bg-black/60 p-4"
    >
      <section className="max-h-[90vh] overflow-auto rounded-2xl bg-white p-4 text-slate-900">
        <img src={image} alt={text} className="w-full max-w-xl" />
        <div className="flex gap-4">
          <button onClick={share}>Share text</button>
          <a href={image} download={'FanPulse-' + saga.snapshotId + '.svg'}>
            Save image
          </a>
          <button onClick={onClose}>Close</button>
        </div>
        <p role="status">{status}</p>
      </section>
    </div>
  )
}
