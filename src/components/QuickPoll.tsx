'use client'
import { useState } from 'react'
import { verdicts } from '@/lib/participation'

export function QuickPoll({ kind, target }: { kind: 'report' | 'match'; target: string | number }) {
  const [saved, setSaved] = useState<{ vote: string; total: number; counts: number[] | null }>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const report = kind === 'report'
  async function send(vote: string) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const res = await fetch('/api/reactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-FanPulse-Ballot': '1' },
        body: JSON.stringify({ kind, target, vote }),
        signal: AbortSignal.timeout(12000),
      })
      if (!res.ok) {
        setError(
          res.status === 422
            ? 'Poll closed.'
            : res.status === 429
              ? 'Try again in a minute.'
              : 'Could not save. Try again.',
        )
        return
      }
      const data = await res.json()
      if (data.vote !== vote || !data.total) throw Error()
      setSaved(data)
    } catch {
      setError('Could not confirm your vote. Try again.')
    } finally {
      setPending(false)
    }
  }
  return (
    <fieldset disabled={pending} className="mt-3 text-xs">
      <legend className="font-bold">{report ? 'Would you back this move?' : 'Was the result fair?'}</legend>
      <div className="mt-2 grid grid-cols-3 gap-1">
        {verdicts.map((v, i) => (
          <button
            key={v}
            aria-pressed={saved?.vote === v}
            onClick={() => send(v)}
            className="min-h-11 rounded-lg border font-semibold aria-pressed:bg-emerald-700 aria-pressed:text-white hover:border-emerald-500"
          >
            {(report ? ['Back it', 'Unsure', 'Pass'] : ['Yes', 'Unsure', 'No'])[i]}
            {saved?.counts && ' · ' + saved.counts[i]}
          </button>
        ))}
      </div>
      <p role="status" className="mt-1 text-muted-foreground">
        {pending
          ? 'Saving…'
          : error ||
            (saved ? 'Saved · ' + saved.total + ' votes' + (saved.counts ? '' : ' · Split at 20 votes') : '')}
      </p>
    </fieldset>
  )
}
