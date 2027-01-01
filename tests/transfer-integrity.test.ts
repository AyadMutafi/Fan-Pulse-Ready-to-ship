import { caseFold } from '../src/lib/transfer-pulse/case-fold.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ballot,
  DAY,
  metricLines,
  reconcile,
  reports,
  social,
  type Item,
  type Report,
  type Snapshot,
} from '../src/lib/transfer-pulse/metrics.ts'
import { shareImage } from '../src/lib/transfer-pulse/share.ts'

const t = Date.UTC(2026, 0, 12),
  at = new Date(t).toISOString()
const sweep = {
  cutoff: at,
  finished: at,
  outcome: 'complete' as const,
  items: [],
}
const rows: Item[] = Array.from({ length: 10 }, (_, i) => {
  const label =
    (
      [
        'excited',
        'excited',
        'excited',
        'skeptical',
        'neutral',
        'neutral',
      ] as const
    )[i] ?? null
  return {
    id: 'test:' + i,
    url: '',
    event: new Date(t - DAY + i).toISOString(),
    text: 'post ' + i,
    author: 'author' + i,
    reason: label ? 'accepted' : 'abstained',
    passage: label ? 'post ' + i : undefined,
    label,
    score: label ? 50 : null,
  }
})
const sample = (items: Item[]) => reconcile(items, t - 7 * DAY, t)
test('1. Seed-only saga, successful empty read and no ballots', () => {
  const s = {
    social: social(sweep, 'complete', t),
    reports: [],
    voteCounts: ballot([]),
    votesAsOf: at,
    asOf: at,
    playerName: 'fixture',
    toClubName: 'test',
    snapshotId: 'fixture',
    fanReadLikelihood: null,
  } as unknown as Snapshot
  const lines = metricLines(s)
  assert.ok(lines.includes('0 posts · Awaiting fan reactions'))
  assert.ok(lines.includes('0 votes · Be the first to vote'))
  assert.equal(s.social.mean, null)
  assert.equal(s.social.caption, null)
  assert.equal(s.voteCounts?.score, null)
  assert.doesNotMatch(shareImage(s), /Bullish|likelihood|neutral \(/)
  assert.equal(social(null, null, t).d, null)
  assert.equal(ballot(null), null)
})
test('2. Collected, classified, neutral, and zero denominator', () => {
  const m = sample(rows)
  assert.deepEqual([m.c, m.d, m.k, m.counts[3]], [10, 10, 6, 2])
  assert.deepEqual(m.pct, [50, 17, 0, 33])
  assert.equal(sample(rows.slice(6)).pct, null)
})
test('3. Native retry, URL alias, reshare and replay', () => {
  const base = sample(rows),
    retry = { ...rows[0], url: 'alias' }
  assert.deepEqual(sample([...rows, retry]), base)
  assert.deepEqual(sample([retry, ...rows].reverse()), base)
  const next = sample([
    ...rows,
    { ...rows[0], id: 'reshare', reshare: rows[0].id },
  ])
  assert.deepEqual([next.c, next.d, next.k, next.mean], [11, 10, 6, base.mean])
  assert.deepEqual(sample([...rows].reverse()), base)
})
test('4. Independent original reports, aliases, withdrawal and expiry', () => {
  const r: Report = {
    id: 'orig',
    handle: 'author',
    name: 'fixture',
    outlet: 'test',
    reportedAt: at,
    url: 'fixture',
    excerpt: 'quoted',
  }
  const check = { id: r.id, report: r, checkedAt: at }
  assert.deepEqual(reports([], t), [])
  assert.equal(
    reports([check, { ...check, report: { ...r, url: 'alias' } }], t).length,
    1,
  )
  const verified = reports(
    [check, { ...check, id: 'second', report: { ...r, id: 'second' } }],
    t,
  )
  assert.equal(verified.length, 2)
  assert.equal(new Set(verified.map((x) => x.handle)).size, 1)
  assert.equal(
    reports(
      [
        check,
        { ...check, checkedAt: new Date(t + 1).toISOString(), report: null },
      ],
      t + 1,
    ).length,
    0,
  )
  assert.equal(reports([check], t + DAY).length, 0)
})
test('5. Approval uses integer bins with a fixed voter denominator', () => {
  const a = ballot([{ vote: 'good' }, { vote: 'bad' }])!,
    b = ballot([{ vote: 'good' }, { vote: 'good' }])!
  assert.deepEqual(
    [a.good, a.mixed, a.bad, a.total, a.approval, a.score],
    [1, 0, 1, 2, 50, 5],
  )
  assert.deepEqual(
    [b.good, b.mixed, b.bad, b.total, b.approval, b.score],
    [2, 0, 0, 2, 100, 10],
  )
})
test('6. Per-saga watermark survives partial and quota; share is pinned', () => {
  const old = {
    ...sweep,
    finished: new Date(t - 31 * 60000).toISOString(),
    cutoff: new Date(t - 31 * 60000).toISOString(),
  }
  assert.equal(social(sweep, 'complete', t).status, 'Fresh')
  assert.equal(social(old, 'complete', t).status, 'Stale')
  assert.equal(social(old, 'partial', t).status, 'Partial coverage')
  assert.deepEqual(
    [social(old, 'quota', t).status, social(old, 'quota', t).lastSuccess],
    ['Quota paused', old.finished],
  )
})
test('Unicode copy identity uses full case folding', () => {
  assert.equal(caseFold('Straße Σς'), caseFold('STRASSE σσ'))
  assert.equal(caseFold('İ'), 'i\u0307')
})
