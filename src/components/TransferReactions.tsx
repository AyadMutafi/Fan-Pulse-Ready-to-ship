// Only a reconciled snapshot can distinguish measured neutrality from legacy
// zero-filled percentages. Never infer contributors from the number of posts.
export interface ReactionSample {
  status: string
  start: string | null
  end: string | null
  k: number | null
  counts: number[] | null
  distinctContributors?: number | null
}

const labels = ['Excited', 'Skeptical', 'Dreading', 'Neutral']
const colors = ['bg-emerald-500', 'bg-amber-500', 'bg-red-500', 'bg-slate-400']

export default function TransferReactions({ sample }: { sample?: ReactionSample }) {
  const { start, end, counts, k, distinctContributors: authors } = sample ?? {}
  const windowKnown = start && end && Date.parse(start) < Date.parse(end)
  const valid =
    windowKnown &&
    sample?.status === 'Fresh' &&
    k &&
    k > 0 &&
    Array.isArray(counts) &&
    counts.length === labels.length &&
    counts.every((n) => Number.isSafeInteger(n) && n >= 0) &&
    counts.reduce((a, b) => a + b, 0) === k
  return (
    <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
      {valid ? (
        <>
          <div aria-hidden className="flex rounded-full overflow-hidden h-2">
            {counts.map((n, i) => (
              <div key={labels[i]} className={colors[i]} style={{ width: `${(100 * n) / k}%` }} />
            ))}
          </div>
          <p>
            {counts
              .map((n, i) => (n ? `${labels[i]} ${n}/${k}` : ''))
              .filter(Boolean)
              .join(' · ')}
          </p>
        </>
      ) : (
        <p>Awaiting enough fan reactions</p>
      )}
      <p>{windowKnown ? `${start} to ${end}` : 'Collection window unavailable'}</p>
      <p>
        {authors != null && Number.isSafeInteger(authors) && authors > 0
          ? `${authors} distinct ${authors === 1 ? 'contributor' : 'contributors'}`
          : 'Contributor count unavailable'}
      </p>
    </div>
  )
}
