'use client'
import { Evidence } from './TransferPulseCard'
import { labels, type Snapshot } from '@/lib/transfer-pulse/metrics'
export default function TransferSagaDetail({
  saga,
  onClose,
}: {
  saga: Snapshot | null
  onClose: () => void
}) {
  if (!saga) return null
  const m = saga.social
  return (
    <div
      role="dialog"
      aria-label="Transfer detail"
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
    >
      <section className="w-full max-w-lg max-h-[90vh] overflow-auto rounded-2xl bg-white p-5 dark:bg-slate-900">
        <button className="float-right" onClick={onClose}>
          Close
        </button>
        <h2 className="text-xl font-bold">
          {saga.playerName} → {saga.toClubName}
        </h2>
        <Evidence saga={saga} />
        {m.d !== null && (
          <p>
            {m.c} collected · {m.d} deduplicated · {m.k} classified ·{' '}
            {m.exclusions} exclusions
          </p>
        )}
        {m.posts.length > 0 && (
          <p>
            Showing {m.posts.length} of {m.d} originals
          </p>
        )}
        {m.posts.map((p) => (
          <p key={p.id}>
            <a className="underline" href={p.url}>
              {p.event}
            </a>{' '}
            · {p.label ?? 'Unclassified'} {p.score}
          </p>
        ))}
        {m.timeline.map((d) => (
          <p className="text-xs my-1" key={d.date}>
            {d.date} {d.partial ? '(partial)' : ''} · {d.d} posts · {d.k}{' '}
            classified
            {d.pct &&
              labels.map((l, i) => (
                <span key={l}>
                  {' '}
                  · {d.counts[i]} {l} ({d.pct![i]}%)
                </span>
              ))}
          </p>
        ))}
        <p className="text-xs break-all">
          {saga.version} · {saga.asOf} · {saga.snapshotId}
        </p>
      </section>
    </div>
  )
}
