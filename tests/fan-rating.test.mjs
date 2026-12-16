import test from 'node:test'
import assert from 'node:assert/strict'
import { evidencedRating, fanRating, ratingLabel } from '../src/lib/fan-rating.ts'
import { playerMood, scoreToMoodEmoji } from '../src/lib/totw-view.ts'

test('both surfaces use the raw fan tier at every boundary', () => {
  for (const [value, emoji, label] of [
    [0, '😡', 'Frustrated'], [24, '😡', 'Frustrated'],
    [25, '😟', 'Concerned'], [44, '😟', 'Concerned'],
    [45, '😐', 'Balanced'], [64, '😐', 'Balanced'],
    [65, '😊', 'Pleased'], [79, '😊', 'Pleased'], [79.99, '😊', 'Pleased'],
    [80, '🤩', 'Thrilled'], [100, '🤩', 'Thrilled'],
  ]) {
    const score = Math.floor(value)
    const rating = fanRating(value)
    assert.deepEqual(rating, { emoji, label, score })
    assert.equal(playerMood(value).label, label)
    assert.equal(scoreToMoodEmoji(value), emoji)
    assert.equal(ratingLabel(rating), `Fan rating: ${label}, ${score} out of 100 fan sentiment`)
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
