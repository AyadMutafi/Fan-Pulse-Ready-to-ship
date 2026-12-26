import test from 'node:test'
import assert from 'node:assert/strict'
import { scoreRow } from '../src/lib/scoring.ts'
import { selectDataXI } from '../src/lib/or/selector.ts'
import { explainSelection } from '../src/lib/or/explain.ts'
import { WEIGHT_RULE } from '../src/lib/or/composite.ts'

const row = (position, i) => {
  const url = 'https://example.org/' + i
  return {
    playerId: String(i),
    playerName: 'Test ' + i,
    teamCode: 'C' + (i % 7),
    position,
    evidenceUrl: url,
    quote: 'test only',
    links: [url],
    stats: { P: i + 1, T: i + 3, raw: 55 + i, epl: i === 0 ? null : 80 - i },
  }
}
const pool = 'GK DF DF DF DF DF MF MF FW FW FW'.split(' ').map(row)
test('5-2-3 is feasible and matches L1 without rounding or imputing', () => {
  const xi = selectDataXI(pool, { side: 'best' })
  assert.equal(xi.formation, '5-2-3')
  for (const p of xi.players) assert.equal(p.score, 100 * scoreRow(pool[+p.playerId]).composite)
  assert.equal(xi.players[0].coverage, 'community')
  assert.equal(explainSelection(pool, xi, WEIGHT_RULE).coverage.communityOnly, 1)
  assert.equal(
    selectDataXI(
      pool.map((p) => ({ ...p, teamCode: 'ONE' })),
      { side: 'best' },
    ),
    null,
  )
})
test('individual minimum excludes missing links and resolves ties deterministically', () => {
  const first = row('DF', 1)
  const second = { ...first, playerId: '2' }
  const bad = { ...row('MF', 0), links: [] }
  const result = selectDataXI([second, bad, first], { side: 'flop' })
  assert.deepEqual(
    result.players.map((p) => p.playerId),
    ['1'],
  )
  assert.equal(selectDataXI([bad], { side: 'flop' }), null)
})
test('club-capped optimum matches exhaustive selection, independent of input order', () => {
  const rows = [...pool, row('MF', 11), row('GK', 12), row('DF', 13), row('FW', 14)]
  rows[12].teamCode = rows[2].teamCode
  const best = selectDataXI(rows, { side: 'best' })
  assert.deepEqual(best, selectDataXI([...rows].reverse(), { side: 'best' }))
  let max = -Infinity
  for (let mask = 0; mask < 2 ** rows.length; mask++) {
    const team = rows.filter((_, i) => mask & (1 << i))
    if (team.length !== 11) continue
    const n = (pos) => team.filter((p) => p.position === pos).length
    if (n('GK') !== 1 || n('DF') < 3 || n('DF') > 5 || n('MF') < 2 || n('MF') > 5 || n('FW') < 1 || n('FW') > 3)
      continue
    if (team.some((p) => team.filter((q) => p.teamCode === q.teamCode).length > 2)) continue
    max = Math.max(
      max,
      team.reduce((v, p) => v + scoreRow(p).composite * 100, 0),
    )
  }
  assert.ok(Math.abs(max - best.total) < 1e-9)
})
