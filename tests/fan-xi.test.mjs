import test from 'node:test'
import assert from 'node:assert/strict'
import { aggregatePosts, selectFanXI, signalRating } from '../src/lib/fan-xi.ts'
import { completeFanXI } from '../src/lib/totw-view.ts'
import { fanRating } from '../src/lib/fan-rating.ts'

const post = (key, stance) => ({
  url: 'https://www.reddit.com/r/test/comments/abc/test/' + key,
  authorKey: key,
  stance,
  excerpt: 'test excerpt',
})
const negative = post('aa', -1)
const positive = post('bb', 1)
test('post identity, excerpt and platform are mandatory, including for zero', () => {
  for (const p of [
    [negative],
    [negative, { ...negative, url: negative.url + '?share=1' }],
    [negative, { ...positive, url: 'https://www.fotmob.com/matches/test' }],
    [negative, { ...positive, url: 'https://www.reddit.com.evil.test/r/test/comments/bb' }],
    [negative, positive].map((p) => ({ ...p, excerpt: ' ' })),
  ])
    assert.equal(aggregatePosts(p), null)
  const result = aggregatePosts([negative, post('cc', -1)])
  assert.deepEqual(signalRating(result), fanRating(0))
  assert.equal(result.sources.reddit, 0)
  assert.equal(result.sources.x, undefined)
  for (const overrides of [
    { quote: '' },
    { playerPosts: 1 },
    { sentiment: null },
    { evidenceUrl: 'https://example.org/score' },
  ])
    assert.equal(signalRating({ ...result, ...overrides }), null)
})
test('platform means remain separate and multiple posts per author have equal author weight', () => {
  const id = String(BigInt(Date.now() - 86400000 - 1288834974657) << 22n)
  const x = { ...positive, url: 'https://x.com/i/status/' + id }
  const result = aggregatePosts([negative, x, { ...post('cc', -1), authorKey: negative.authorKey }])
  assert.deepEqual(result.sources, { reddit: 0, x: 100 })
  assert.equal(result.sentiment, 50)
  assert.deepEqual(signalRating(result), fanRating(50))
})
test('select full formations from fan reactions in both directions without performance inputs', () => {
  const players = [-1, 1].flatMap((stance) =>
    ['GK', 'DF', 'DF', 'DF', 'DF', 'MF', 'MF', 'MF', 'FW', 'FW', 'FW'].map((position, i) => {
      const id = (stance === 1 ? 'high' : 'low') + i
      return {
        position,
        playerId: id,
        name: id,
        clubCode: 'ARS',
        posts: [post(id + 'a', stance), post(id + 'b', stance)],
      }
    }),
  )
  for (const [side, expected] of [
    ['totw', 100],
    ['flops', 0],
  ]) {
    const team = selectFanXI({ players }, side)
    assert(completeFanXI(team))
    assert(team.every((p) => p.sentiment === expected && signalRating(p).emoji === fanRating(expected).emoji))
    assert.deepEqual(selectFanXI({ players: players.filter((p) => p.position !== 'GK') }, side), [])
  }
})
