import { test } from 'node:test'
import assert from 'node:assert/strict'
import { completeLineup, completeFanXI, xiTitle } from '../src/lib/totw-view.ts'

const players = Array.from({ length: 11 }, (_, order) => ({
  order, playerName: 'Player ' + order, teamCode: 'ARS', sentiment: null,
}))
const rated = players.map(p => ({ ...p, sentiment: 0, quote:'test excerpt', playerPosts: 2, evidenceUrl: 'https://www.reddit.com/r/test/comments/abc/test/id'+p.order }))

for (const type of ['totw', 'flops']) {
  test(type + ' shows a provisional XI until all eleven have evidence', () => {
    for (let count = 0; count <= 11; count++) {
      const rows = [...rated.slice(0,count), ...players.slice(count)]
      assert.equal(completeLineup(rows), true)
      assert.equal(completeFanXI(rows), count === 11)
      assert.equal(xiTitle({type, players:rows}).startsWith('Provisional XI'), count < 11)
    }
    assert.equal(completeFanXI(rated.map(p => ({...p, evidenceUrl: ''}))), false)
  })
}
test('invalid formations cannot render a full pitch', () => {
  assert.equal(completeLineup(players.slice(1)), false)
  for (const patch of [{ order: 1 }, { order: 11 }, { order: 0.5 }, { playerName: ' ' },
    { teamCode: ' ' }, { playerName: ' player   1 ', teamCode: 'ars' }]) {
    assert.equal(completeLineup([{...players[0], ...patch}, ...players.slice(1)]), false)
  }
})
