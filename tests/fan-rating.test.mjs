import test from 'node:test'
import assert from 'node:assert/strict'
import { evidencedRating, fanRating, ratingLabel } from '../src/lib/fan-rating.ts'
import { playerMood, scoreToMoodEmoji } from '../src/lib/totw-view.ts'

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
