import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calculate, deadline, snapshot, day } from '../src/lib/day-one.ts'
import { publishedFanWeeks } from '../src/lib/published-fan-weeks.ts'
import { completeFanXI, boardMood } from '../src/lib/totw-view.ts'

const week = publishedFanWeeks.find((w) => w.matchweek === 16)
const round = { week: 16, finishes: { 1: '2026-12-19T20:01:00Z', 2: '2026-12-20T20:04:22Z' } }
const fixtures = [1, 2].map((id) => ({ id, event: 16, finished: true, kickoff_time: '2026-12-19T16:00:00Z' }))
const due = Date.parse(round.finishes[2]) + day
const freeze = (players = week.players, votes = [], input = round) =>
  snapshot({ ...week, players }, input, votes, due, due)
test('net preserves disagreement, neutrals count and shrinkage subsides', () => {
  assert.equal(calculate(5, 5, 0).raw, 50)
  assert.equal(calculate(1, 0, 1).raw, 75)
  assert.equal(calculate(2, 0, 0).smoothed.toFixed(1), '64.3')
  assert.equal(calculate(50, 0, 0).smoothed.toFixed(1), '95.5')
  assert.equal(calculate(0, 0, 0), null)
  assert.equal(calculate(1, 1, 0, 8).final, 59)
  assert.equal(calculate(1, 1, 0, 0).final, 35)
  for (const value of [undefined, null, 11, NaN]) assert.equal(calculate(1, 1, 0, value).final, 50)
})
test('last full time plus 24h, no early lock or incomplete fixture list', () => {
  assert.equal(deadline(round, fixtures), due)
  assert.equal(deadline(round, fixtures.slice(1)), null)
  assert.equal(deadline(round, [fixtures[0], { ...fixtures[1], finished: false }]), null)
  assert.equal(snapshot(week, round, [], due, due - 1), null)
})
test('MW16 selection is deterministic, disjoint and low scores go to Crisis', () => {
  const { totw, flops, pool } = freeze()
  assert.ok(completeFanXI(totw) && completeFanXI(flops))
  assert.equal(new Set([...totw, ...flops].map((p) => p.playerId)).size, 22)
  assert.deepEqual(freeze([...week.players].reverse()).totw, totw)
  for (const p of [...totw, ...flops]) assert.ok(boardMood(p))
  assert.equal(flops[0].sentiment, Math.min(...pool.filter((p) => p.position === 'GK').map((p) => p.sentiment)))
  assert.ok(totw[0].sentiment > flops[0].sentiment)
  assert.deepEqual(freeze(week.players.filter((p) => p.position !== 'GK')).totw, [])
})
test('one linked post qualifies, missing evidence excludes even with votes', () => {
  const p = week.players[0],
    post = p.posts[0]
  const votes = [{ name: p.name, club: p.clubCode, player: 1, mood: 'Dreadful' }]
  assert.equal(freeze([{ ...p, posts: [{ ...post, url: '' }] }], votes).pool.length, 0)
  const [row] = freeze([{ ...p, posts: [post] }], votes, {
    ...round,
    ratings: { [p.playerId]: { value: 8, url: 'https://www.premierleague.com/player' } },
  }).pool
  assert.equal(row.stats.final, 59)
  assert.ok(boardMood(freeze([{ ...p, posts: [post] }]).pool[0]))
})
test('verified volume then ID break equal ratings', () => {
  const p = week.players[0]
  const rows = ['c', 'b', 'a'].map((id) => ({
    ...p,
    playerId: id,
    name: id,
    posts: p.posts.slice(0, id === 'a' ? 1 : 2).map((post) => ({ ...post, stance: 0 })),
  }))
  assert.equal(freeze([...rows, ...week.players.filter((p) => p.position !== 'GK')]).totw[0].playerId, 'b')
})
