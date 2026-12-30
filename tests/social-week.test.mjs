import test from 'node:test'
import assert from 'node:assert/strict'
import { attribute, participants, socialWeek, xLimit, redditEnabled } from '../src/lib/social-week.ts'
import { snapshot } from '../src/lib/day-one.ts'
import { boardMood } from '../src/lib/totw-view.ts'
const due = Date.now() - 60000,
  start = due - 90000000,
  time = start + 7200000
const game = { id: 1, team_h: 1, team_a: 2, kickoff_time: new Date(start).toISOString() }
const teams = [
  { id: 1, name: 'Arsenal' },
  { id: 2, name: 'Fulham' },
]
const codes = new Map([
  [1, { code: 'ARS' }],
  [2, { code: 'FUL' }],
])
const elements = ['Test One', 'Example One', 'Test Alpha', 'Test Bench'].map((name, i) => ({
  id: i + 1,
  first_name: name.split(' ')[0],
  second_name: name.split(' ')[1],
  web_name: name.split(' ')[1],
  team: (i % 2) + 1,
  element_type: i + 1,
}))
const rows = elements.map((p) => ({
  id: p.id,
  explain: [{ fixture: 1, stats: [{ identifier: 'minutes', value: p.id === 4 ? 0 : 60 }] }],
}))
const roster = participants(game, elements, codes, rows)
const post = {
  url: 'https://www.reddit.com/r/soccer/comments/abc/comment/xyz/',
  time,
  author: 'user',
  text: 'Alpha was brilliant',
}
test('only active players, unique mentions, valid links, within cutoff and explicit stance', () => {
  assert.equal(roster.length, 3)
  assert.equal(attribute(post, roster, start, due).post.stance, 1)
  for (const text of [
    'One was excellent',
    'Bench was great',
    'Alpha was not good',
    'Alpha and Test One were great',
    'Alpha was poor?',
    'Alpha was playing',
    'Alpha was good /s',
  ]) {
    assert.equal(attribute({ ...post, text }, roster, start, due), undefined)
  }
  for (const change of [{ url: '' }, { time: due }, { time: start - 1 }, { url: 'http://reddit.com/' }])
    assert.equal(attribute({ ...post, ...change }, roster, start, due), undefined)
})
test('no implicit API spend or unapproved Reddit calls', async (t) => {
  assert.equal(xLimit({ X_BEARER_TOKEN: 'token' }), 0)
  assert.equal(redditEnabled({ REDDIT_CLIENT_ID: 'id' }), false)
  const request = t.mock.method(globalThis, 'fetch', () => {
    throw Error()
  })
  assert.equal(await socialWeek(16, [game], teams, elements, codes, rows, due, {}, async () => true), null)
  assert.equal(request.mock.callCount(), 0)
})
test('provider metadata, duplicates, author cap and URL gate survive the snapshot', async (t) => {
  const env = {
    REDDIT_APPROVED: '1',
    REDDIT_NO_COST: '1',
    REDDIT_CLIENT_ID: 'id',
    REDDIT_CLIENT_SECRET: 'secret',
    REDDIT_USER_AGENT: 'app',
    FANPULSE_X_MONTHLY_POSTS: '10',
    X_BEARER_TOKEN: 'test',
  }
  const id = String(BigInt(time - 1288834974657) << 22n)
  const comments = ['Alpha was brilliant', 'Alpha was brilliant!', 'Alpha was poor', 'Alpha was good'].map(
    (body, i) => ({
      kind: 't1',
      data: {
        body,
        id: 'p' + i,
        author: ['a', 'b', 'a', '[deleted]'][i],
        link_id: 't3_abc',
        created_utc: time / 1000,
      },
    }),
  )
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.endsWith('access_token')) return Response.json({ access_token: 'r' })
    if (url.includes('/search?'))
      return Response.json({
        data: {
          children: [
            {
              data: {
                id: 'abc',
                subreddit: 'soccer',
                title: 'Match Thread Arsenal vs Fulham',
                created_utc: start / 1000,
              },
            },
          ],
        },
      })
    if (url.includes('/comments/')) return Response.json([{}, { data: { children: comments } }])
    const tweet = {
      author_id: '12',
      id,
      created_at: new Date(time).toISOString(),
      text: 'Arsenal match today, Alpha was awful',
    }
    return Response.json({
      meta: { result_count: 2 },
      data: [tweet, { ...tweet, id: '123456789123456789', text: 'Arsenal match today Alpha was excellent' }],
    })
  })
  const edition = await socialWeek(16, [game], teams, elements, codes, rows, due, env, async () => true)
  assert.equal(edition.players.length, 1)
  const locked = snapshot(edition, { week: 16 }, [], due, Date.now())
  assert.equal(locked.pool[0].stats.T, 2)
  assert.equal(locked.pool[0].stats.final, 50)
  assert.ok(boardMood(locked.pool[0]))
  assert.equal(boardMood({ ...locked.pool[0], evidenceUrl: '' }), undefined)
})

test('direct football opinions across eight languages require one eligible target and valid evidence',()=>{
  for(const phrase of ['ran the show','a été magnifique','fue un crack','foi brilhante','è stato bravissimo','el millor','a fost genial','كان رائع']){
    assert.equal(attribute({...post,text:'Alpha '+phrase},roster,start,due)?.post.stance,1,phrase)
  }
  for(const phrase of ['made a howler','était nul','fue pésimo','foi fraco','è stato deludente','dolent','a fost slab','كان سيء']){
    assert.equal(attribute({...post,text:'Alpha '+phrase},roster,start,due)?.post.stance,-1,phrase)
  }
  for(const text of ['Alpha was brilliant 🙄','Alpha was good but the ref was awful','Alpha no fue un crack','Alpha لم يكن رائع','Alpha a été magnifique ?','Alpha was a liability in the fantasy market']){
    assert.equal(attribute({...post,text},roster,start,due),undefined,text)
  }
  assert.equal(attribute({...post,url:'',text:'Alpha ran the show'},roster,start,due),undefined)
})
