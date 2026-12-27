import test from 'node:test'
import assert from 'node:assert/strict'
import { observedMood } from '../src/lib/observed-mood.ts'
import { homeBoards } from '../src/lib/home-boards.ts'
import { boardMood } from '../src/lib/totw-view.ts'
import { revealedVote, castVote } from '../src/lib/matchday.ts'

const url = 'https://www.reddit.com/r/test/comments/abc/test/def'
const stats = { P: 4, T: 4, raw: 100, epl: null }
const player = { playerId: 'a', evidenceUrl: url, sentiment: 54, stats, playerPosts: 4, quote: 'fixture' }
test('unanimity is visible even when support is uncertain', () => {
  const boards = homeBoards([player])
  const mood = boardMood(player)
  for (const item of [boards.hyped[0], boards.trusted[0]]) assert.deepEqual(item.mood, mood)
  assert.equal(mood.emoji, '🤩')
  assert.equal(mood.early, true)
  assert.equal(mood.supportFloor, 51)
  assert.equal(observedMood({...stats, T: 29, P: 29}, url).early, true)
  assert.equal(observedMood({...stats, T: 30, P: 30}, url).early, false)
})
test('mixed and negative observations stay distinct and evidence remains mandatory', () => {
  assert.equal(observedMood({...stats, P: 0, raw: 50}, url).emoji, '😬')
  assert.equal(observedMood({...stats, P: 0, raw: 0}, url).emoji, '🤢')
  assert.equal(observedMood(stats, 'http://example.org/test'), null)
  assert.equal(observedMood({...stats, T: 0}, url), null)
  assert.equal(boardMood({...player, quote: ''}), undefined)
  assert.equal(boardMood({...player, playerPosts: 3}), undefined)
})
test('only voted clubs reveal and reason mismatches cannot confirm a ballot', async t => {
  const votes = ['ARS','MUN'].map(teamCode => ({teamCode, score: 75, count: 3}))
  const data = {votes, myVotes: [votes[0]]}
  assert.equal(revealedVote(data,'ARS'), votes[0])
  assert.equal(revealedVote(data,'MUN'), undefined)
  t.mock.method(globalThis,'fetch',async (_, init) => Response.json({success:true,vote:{...JSON.parse(init.body),reason:'Defence'}}))
  await assert.rejects(castVote('session','ARS',75,'Tactics'), /unconfirmed/)
  await castVote('session','ARS',75,'Defence')
})
