import test from 'node:test'
import assert from 'node:assert/strict'
import { evidencedRating, fanRating, ratingLabel } from '../src/lib/fan-rating.ts'
import { playerMood, scoreToMoodEmoji } from '../src/lib/totw-view.ts'
import * as ballot from '../src/lib/player-ballot.ts'

test('both surfaces use the raw fan tier at every boundary', () => {
  const tiers = [
    ['🤢', 'Dreadful'],
    ['😫', 'Very poor'],
    ['😖', 'Poor'],
    ['😕', 'Disappointing'],
    ['🙁', 'Below average'],
    ['😬', 'Mixed'],
    ['👍', 'Good'],
    ['🍿', 'Box Office'],
    ['🔥', 'Excellent'],
    ['🤩', 'Outstanding'],
  ]
  for (const [i, [emoji, label]] of tiers.entries()) {
    for (const value of [10 * i, 10 * i + 9.99, ...(i === 9 ? [100] : [])]) {
      const score = Math.floor(value)
      const rating = fanRating(value)
      assert.deepEqual(rating, { emoji, label, score })
      assert.deepEqual(evidencedRating(value, 'https://example.org/post'), rating)
      assert.equal(playerMood(value).label, label)
      assert.equal(scoreToMoodEmoji(value), emoji)
      assert.equal(ratingLabel(rating), `Fan rating: ${label}, ${score} out of 100 fan sentiment`)
    }
  }
})

test('both evidence and a real score are required, including for zero', () => {
  const url = 'https://example.org/reactions'
  for (const value of [null, undefined, true, '65', {}, NaN, Infinity, -Infinity, -0.01, 100.01]) {
    assert.equal(fanRating(value), null)
    assert.equal(evidencedRating(value, url), null)
  }
  for (const missing of [undefined, null, '', ' ', 'javascript:void(0)', 'https://bad host/x']) {
    assert.equal(evidencedRating(80, missing), null)
  }
  assert.equal(evidencedRating(0, url).score, 0)
})

test('ARS v MUN roster keeps to the two fixture sides across the gameweek', () => {
  // 2026/27 authoritative FPL bindings (bootstrap-static, verified 2026-12-22):
  // Konsa (#31), Guimarães (#452) and Tzolis (#557) play for ARS; Tielemans
  // (#43) came on for MUN in fixture 151. The reported "contaminated" panel
  // was therefore correct data — this test locks in the real invariant:
  // rateable players only ever come from the two fixture sides.
  const teams = new Map([[1, { code: 'ARS' }], [2, { code: 'AVL' }], [16, { code: 'MUN' }], [17, { code: 'NEW' }]])
  const elements = [
    { id: 1, team: 1, first_name: 'David', second_name: 'Raya', web_name: 'Raya' },
    { id: 31, team: 1, first_name: 'Ezri', second_name: 'Konsa', web_name: 'Konsa' },
    { id: 452, team: 1, first_name: 'Bruno', second_name: 'Guimarães Rodriguez Moura', web_name: 'Bruno G.' },
    { id: 557, team: 1, first_name: 'Christos', second_name: 'Tzolis', web_name: 'Tzolis' },
    { id: 43, team: 16, first_name: 'Youri', second_name: 'Tielemans', web_name: 'Tielemans' },
    { id: 413, team: 16, first_name: 'Altay', second_name: 'Bayındır', web_name: 'Bayındır' },
    { id: 800, team: 17, first_name: 'Alexander', second_name: 'Isak', web_name: 'Isak' },
    { id: 801, team: 2, first_name: 'Ollie', second_name: 'Watkins', web_name: 'Watkins' },
  ]
  const rows = [
    { id: 1, explain: [{ fixture: 151, stats: [{ identifier: 'minutes', value: 90 }] }] },
    { id: 31, explain: [{ fixture: 151, stats: [{ identifier: 'minutes', value: 90 }] }] },
    { id: 452, explain: [{ fixture: 151, stats: [{ identifier: 'minutes', value: 82 }] }] },
    { id: 557, explain: [{ fixture: 151, stats: [{ identifier: 'minutes', value: 90 }] }] },
    { id: 43, explain: [{ fixture: 151, stats: [{ identifier: 'minutes', value: 24 }] }] },
    { id: 413, explain: [{ fixture: 151, stats: [{ identifier: 'minutes', value: 90 }] }] },
    { id: 800, explain: [{ fixture: 152, stats: [{ identifier: 'minutes', value: 90 }] }] },
    { id: 801, explain: [{ fixture: 150, stats: [{ identifier: 'minutes', value: 64 }] }] },
  ]
  const minutes = ballot.appearanceMinutes(rows, 151)
  const squad = ballot.fixtureSquad(elements, teams, minutes, 1, 16)
  assert.deepEqual(new Set(squad.map(p => p.club)), new Set(['ARS', 'MUN']))
  assert.deepEqual(squad.map(p => p.id).sort((a, b) => a - b), [1, 31, 43, 413, 452, 557])
  assert.equal(squad.some(p => p.club === 'NEW' || p.club === 'AVL'), false)
  assert.equal([1, 16].every(id => squad.some(p => p.team === id)), true)
})

test('double gameweek minutes stay fixture-scoped and the 503 guard stays reachable', () => {
  const teams = new Map([[1, { code: 'ARS' }], [16, { code: 'MUN' }]])
  const rows = [
    { id: 5, explain: [{ fixture: 150, stats: [{ identifier: 'minutes', value: 90 }] }, { fixture: 151, stats: [{ identifier: 'minutes', value: 12 }] }] },
    { id: 6, explain: [{ fixture: 151, stats: [{ identifier: 'minutes', value: 90 }] }] },
    { id: 7, explain: [{ fixture: 150, stats: [{ identifier: 'minutes', value: 90 }] }] },
  ]
  const minutes = ballot.appearanceMinutes(rows, 151)
  assert.deepEqual([...minutes].sort((a, b) => a[0] - b[0]), [[5, 12], [6, 90]])
  const elements = [
    { id: 5, team: 1, first_name: 'A', second_name: 'Five', web_name: 'Five' },
    { id: 6, team: 16, first_name: 'B', second_name: 'Six', web_name: 'Six' },
  ]
  const squad = ballot.fixtureSquad(elements, teams, minutes, 1, 16)
  assert.deepEqual(squad.map(p => [p.id, p.minutes]), [[5, 12], [6, 90]])
  // One-sided live data must stay rejectable: both guard legs fire.
  const half = ballot.fixtureSquad(elements.filter(p => p.team === 1), teams, minutes, 1, 16)
  assert.equal(new Set(half.map(p => p.club)).size !== 2, true)
  assert.equal([1, 16].every(id => half.some(p => p.team === id)), false)
})
