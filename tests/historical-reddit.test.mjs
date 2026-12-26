import test from 'node:test'
import assert from 'node:assert/strict'
import { check, collect, timingFromFeed, windowFor } from '../scripts/historical-window.mjs'

// Synthetic boundary cases only. No external access or stored evidence.
const row = { week: 1, fixtureDate: '2026-08-22', opponent: 'AFC Bournemouth',
  comment: 'https://www.reddit.com/r/test/comments/abc/comment/xyz/', fragment: 'example' }
const post = { id: 'xyz', link_id: 't3_abc', subreddit: 'Test', edited: false, author: 'reader',
  body: 'example text', created_utc: Date.parse('2026-08-22T13:00:00Z') / 1000 }
const now = Date.parse('2026-08-26T00:00:00Z')
const start = post.created_utc * 1000
const end = Date.parse('2026-08-25T21:01:00Z')
function inputs() {
  const teams = Array.from({ length: 20 }, (_, i) => ({ id: i+1, name: ['Man City','Bournemouth'][i] ?? 'Team'+i }))
  const fixtures = Array.from({ length: 10 }, (_, i) => ({
    event: 1, id: i+1, team_h: 2*i+1, team_a: 2*i+2, finished: true,
    kickoff_time: i === 9 ? '2026-08-24T19:00:00Z' : '2026-08-22T13:00:00Z',
  }))
  const finishes = Object.fromEntries(fixtures.map(f =>
    [f.id, f.id === 10 ? '2026-08-24T21:01:00Z' : '2026-08-22T15:01:00Z']))
  return { fixtures, teams, rounds: [{ week: 1, finishes }] }
}
const resolve = data => windowFor(row, 'Manchester City', data, now)
test('latest FT controls the exclusive deadline, kickoff is inclusive', () => {
  const window = resolve(inputs())
  assert.deepEqual(window, { start, end })
  for (const [time, status] of [[start-1000,'before-kickoff'],[start,'in-window'],
    [end-1000,'in-window'],[end,'late'],[end+1000,'late']])
    assert.equal(check(row, { ...post, created_utc: time/1000 }, window, now).status, status)
})
test('incomplete, malformed, duplicate or mismatched fixture inputs stay unresolved', () => {
  for (const mutate of [
    d => d.fixtures.pop(), d => { delete d.rounds[0].finishes[10] },
    d => { d.fixtures[9].finished = false }, d => { d.fixtures[3].id = 1 },
    d => { d.fixtures[0].kickoff_time = '2026-08-22' }, d => { d.teams[0].name = 'Other' },
    d => { d.rounds[0].finishes[10] = '2026-08-24T18:00:00Z' },
    d => d.rounds.push(d.rounds[0]),
  ]) {
    const data = inputs()
    mutate(data)
    assert.equal(resolve(data), null)
  }
  assert.equal(windowFor(row, 'Manchester City', inputs(), end - 1), null)
  assert.equal(check(row, post, null, now).status, 'missing-timing')
})
test('identity, content and UTC are required even with a valid round', () => {
  const w = resolve(inputs())
  assert.equal(check(row, undefined, w, now).status, 'missing-metadata')
  for (const change of [{ id:'other' },{ link_id:'t3_other' },{ subreddit:'elsewhere' },
    { removed_by_category:'moderator' },{ body:'[removed]' },{ author:'[deleted]' },{ edited:1 },{ created_utc:null },
    { created_utc:start },{ created_utc:now/1000+1 }])
    assert.equal(check(row, { ...post, ...change }, w, now).status, 'invalid-metadata')
})
test('bounded OAuth lookup only after both flags, no paid feeds', async t => {
  const env = { REDDIT_CLIENT_ID:'test', REDDIT_CLIENT_SECRET:'test', REDDIT_USER_AGENT:'test',
    REDDIT_APPROVED:'1', REDDIT_NO_COST:'1' }
  const calls = []
  const { fixtures, teams, rounds } = inputs()
  const replies = [{ access_token:'test' }, { kind:'Listing', data:{ children:[{ kind:'t1', data:post }] } },
    fixtures, { teams }]
  t.mock.method(globalThis,'fetch', async (url, opts) => {
    calls.push([new URL(url), opts])
    return Response.json(replies.shift())
  })
  for (const key of ['REDDIT_APPROVED','REDDIT_NO_COST','REDDIT_CLIENT_SECRET'])
    await assert.rejects(collect(['xyz'], { ...env, [key]:'' }))
  await assert.rejects(collect(Array(101).fill('xyz'),env))
  assert.equal(await timingFromFeed(env),null)
  assert.equal(calls.length,0)
  const listing = await collect(['xyz'],env)
  const timing = await timingFromFeed({ EPL_REVIEWED_ROUNDS: JSON.stringify(rounds) })
  assert.equal(check(row,listing.data.children[0].data,resolve(timing),now).status,'in-window')
  assert.deepEqual(calls.map(([u]) => u.hostname), ['www.reddit.com','oauth.reddit.com',
    'fantasy.premierleague.com','fantasy.premierleague.com'])
  assert.equal(calls[1][0].searchParams.get('id'),'t1_xyz')
  assert.equal(calls[1][1].headers.Authorization,'Bearer test')
  assert(calls.every(([,o]) => o.redirect === 'error'))
  assert(!calls[2][1].headers.Authorization)
})
