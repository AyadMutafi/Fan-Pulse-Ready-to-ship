import { test } from 'node:test'
import assert from 'node:assert/strict'
import { weeklyPlayer } from '../src/lib/weekly-ballot.ts'

const target = { name: 'Alex Park', club: 'ARS', week: 15 }
const player = { id: 12, club: 'ARS', name: 'Alex Park', minutes: 1 }
const ballot = { week: 15, players: [player, { ...player, id: 13, club: 'CHE' }] }

test('returns only the exact matchweek, club and full name', () => {
  assert.equal(weeklyPlayer(ballot, target)?.id, 12)
  for (const mismatch of [{ week: 14 }, { club: 'LIV' }, { name: 'Park' }]) {
    assert.equal(weeklyPlayer(ballot, { ...target, ...mismatch }), undefined)
  }
})
test('ambiguous or unused players cannot receive a pitch vote', () => {
  for (const players of [[], [player, { ...player, id: 14 }], [{ ...player, minutes: 0 }]]) {
    assert.equal(weeklyPlayer({ ...ballot, players }, target), undefined)
  }
})
