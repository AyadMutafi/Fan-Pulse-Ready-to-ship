import test from 'node:test'
import assert from 'node:assert/strict'
import { homeBoards } from '../src/lib/home-boards.ts'
import { buildTopBoards } from '../src/lib/scoring.ts'

const row = (id, P, T, epl) => ({
  playerId: id,
  playerName: id,
  teamCode: 'ARS',
  position: 'MF',
  evidenceUrl: 'https://example.org/' + id,
  stats: { P, T, raw: (100 * P) / T, epl },
})
test('homepage retains both L1 rankings over the complete pool and flags missing ratings', () => {
  const pool = [
    row('a', 2, 2, 100),
    row('b', 40, 50, 0),
    row('c', 7, 12, null),
    ...Array.from({ length: 10 }, (_, i) => row('d' + i, 0, 30, 0)),
  ]
  const view = homeBoards(pool)
  const expected = buildTopBoards(pool)
  for (const key of ['hyped', 'trusted'])
    assert.deepEqual(
      view[key].map(({ mood, ...r }) => r),
      expected[key],
    )
  assert.notEqual(view.hyped[0].playerId, view.trusted[0].playerId)
  assert.ok(view.hyped.find((p) => p.playerId === 'c').renormalized)
  assert.deepEqual(homeBoards([]).trusted, [])
})
test('the evidence gate suppresses both badges without a URL', () => {
  const view = homeBoards([{ ...row('a', 3, 3, 90), evidenceUrl: '' }])
  for (const key of ['hyped', 'trusted']) assert.equal(view[key][0].mood, null)
})
