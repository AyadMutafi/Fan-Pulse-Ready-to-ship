import { caseFold } from '../../src/lib/transfer-pulse/case-fold'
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
} from '../../src/lib/transfer-pulse/metrics'
import {
  computeLeaguePulseScore as rate,
  selectXI,
  standings,
  type Week,
  type Candidate,
} from '../../src/lib/league-pulse-engine'
import { shareImage } from '../../src/lib/transfer-pulse/share'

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
function week(): Week {
  return {
    player: 'A',
    week: '2026-W02',
    fixtures: ['fixture'],
    identityResolved: true,
    integrityClear: true,
    slots: [0, 1, 2, 3].map((i) => ({ id: 'slot' + i, complete: i !== 3 })),
    opinions: Array.from({ length: 20 }, (_, i) => ({
      player: 'A',
      id: 'post' + i,
      author: 'x:' + Math.floor(i / 2),
      fixture: 'fixture',
      event: new Date(t - DAY + i).toISOString(),
      slot: 'slot0',
      type: 'PERFORMANCE_OPINION',
      direction: i < 16 ? 1 : -1,
    })),
  }
}
test('7. Equal-author score, match-stat independence, cap and deterministic replay', () => {
  const w = week(),
    base = rate(w)
  assert.deepEqual([base.score, base.pointsTenths], [80, 80])
  const noise = {
    ...w,
    goals: 10,
    minutes: 81,
    votes: 200,
    opinions: [
      ...w.opinions,
      { ...w.opinions[0], id: 'campaign', type: 'AWARD_CAMPAIGN' },
    ],
  }
  assert.deepEqual(rate(noise), base)
  const extra = [2, 3].map((i) => ({
    ...w.opinions[0],
    id: 'extra' + i,
    event: new Date(t + i).toISOString(),
  }))
  const capped = rate({ ...w, opinions: [...w.opinions, ...extra] })
  assert.equal(capped.P, 21)
  assert.ok(!capped.members.includes('extra3'))
  assert.deepEqual(
    capped,
    rate({ ...w, opinions: [...extra, ...w.opinions].reverse() }),
  )
})
test('8. Independent P, U, scheduled coverage, timeout and real 50/0', () => {
  const w = week()
  for (const input of [
    { ...w, opinions: w.opinions.slice(1) },
    {
      ...w,
      opinions: w.opinions.map((p, i) => ({ ...p, author: 'x:' + (i % 9) })),
    },
    { ...w, slots: w.slots.map((p, i) => ({ ...p, complete: i < 2 })) },
    { ...w, slots: [] },
    { ...w, slots: w.slots.map((s) => ({ ...s, complete: false })) },
  ]) {
    const r = rate(input)
    assert.equal(r.score, null)
    assert.equal(r.pointsTenths, null)
    assert.equal(r.status, 'Awaiting enough fan reactions')
  }
  assert.equal(
    rate({ ...w, opinions: w.opinions.map((p) => ({ ...p, direction: 0 })) })
      .score,
    50,
  )
  assert.equal(
    rate({ ...w, opinions: w.opinions.map((p) => ({ ...p, direction: -1 })) })
      .score,
    0,
  )
})
test('9. Mixed-target passages, bare scoreline, award campaign and failed item', () => {
  const w = week()
  const a = w.opinions.map((p) => ({ ...p, direction: 1 as const })),
    b = a.map((p) => ({ ...p, player: 'B', direction: -1 as const }))
  const opinions = [
    ...a,
    ...b,
    ...['OFF_TOPIC', 'AWARD_CAMPAIGN', 'NOISE'].map((type) => ({
      ...a[0],
      id: type,
      type,
    })),
    { ...a[0], id: 'failed', direction: null },
  ]
  assert.equal(rate({ ...w, opinions }).score, 100)
  assert.equal(rate({ ...w, player: 'B', opinions }).score, 0)
})
test('10. Frozen rows, latest common week, coverage and shared competition ranks', () => {
  const row = (
    id: string,
    week: string,
    n: number,
    pointsTenths: number,
    complete = 9,
  ) => ({ id, week, score: { n, d: 1 }, pointsTenths, complete, scheduled: 10 })
  const rows = [
    row('A', '2', 82, 82),
    row('A', '1', 78, 78),
    row('B', '2', 81, 81),
    row('B', '1', 79, 79),
    row('C', '2', 82, 82, 8),
    row('C', '1', 78, 78, 8),
    row('D', '2', 82, 82),
    row('D', '1', 78, 78),
    row('E', '1', 80, 160),
  ]
  const r = standings(rows, '2')
  assert.deepEqual(
    r.map((p) => [p.id, p.rank]),
    [
      ['A', 1],
      ['D', 1],
      ['C', 3],
      ['B', 4],
      ['E', 5],
    ],
  )
  assert.deepEqual(standings([...rows, ...rows].reverse(), '2'), r)
})
test('11. Both primary XIs, formation cap, ties, nine eligible and order independence', () => {
  const players: Candidate[] = Array.from({ length: 12 }, (_, i) => ({
    id: String(i).padStart(2, '0'),
    score: { n: 90, d: 1 },
    authors: 10,
    coverage: { n: 3, d: 4 },
    club: i < 4 ? 'club0' : 'club' + i,
    position: ['GK', 'DEF', 'MID', 'FWD'][i % 4],
  }))
  for (const flops of [true, false]) {
    assert.deepEqual(
      selectXI(players, flops),
      selectXI([...players].reverse(), flops),
    )
    assert.equal(
      selectXI(players, flops).filter((p) => p.club === 'club0').length,
      4,
    )
    assert.equal(selectXI(players.slice(0, 9), flops).length, 9)
    const formation = selectXI(players, flops, true)
    assert.ok(formation.filter((p) => p.club === 'club0').length <= 3)
    assert.deepEqual(formation, selectXI([...players].reverse(), flops, true))
  }
})

test('Unicode copy identity uses full case folding', () => {
  assert.equal(caseFold('Straße Σς'), caseFold('STRASSE σσ'))
  assert.equal(caseFold('İ'), 'i\u0307')
})
