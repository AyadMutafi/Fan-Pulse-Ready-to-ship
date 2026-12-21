import { test } from 'node:test'
import assert from 'node:assert/strict'
import { communityReaction } from '../src/lib/weekly-reactions.ts'

const group = (mood, count, patch = {}) => ({
  fixture: 20, player: 12, club: 'ARS', name: 'Alex Park', mood, _count: { _all: count }, ...patch,
})
const read = (...rows) => communityReaction(rows, 'ARS', 'Alex Park')
test('only the majority of eligible ballots is displayed', () => {
  assert.deepEqual(read(group('Pleased', 11),group('Balanced', 9), group('Thrilled', 50, {club:'LIV'})),
    {mood:'Pleased', votes:11, ballots:20})
  assert.equal(read(group('Pleased',19)), undefined)
  assert.equal(read(group('Pleased',10),group('Balanced',10)), undefined)
  assert.equal(read(group('Other',21)), undefined)
})
test('exclude ambiguous player identities and double fixtures', () => {
  for (const patch of [{ fixture:21 }, { player:13 }]) {
    assert.equal(read(group('Pleased',21),group('Balanced',1,patch)),undefined)
  }
})
