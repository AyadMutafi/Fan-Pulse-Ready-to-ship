import test from 'node:test'
import assert from 'node:assert/strict'
import { clearFixturesCache, fetchUpcomingEPLFixtures } from '../src/lib/epl-fixtures.ts'
import { upcoming } from '../src/lib/matchday.ts'

test('the card rechecks an unchanged query result at kickoff and after resume', () => {
  const now = Date.UTC(2027, 0, 2)
  const cached = [-1, 1].map(offset => ({
    status:'upcoming', kickoffAt:new Date(now + offset).toISOString(),
    homeTeamName:'Arsenal', awayTeamName:'Manchester United', homeTeamCode:'ARS', awayTeamCode:'MUN',
  }))
  assert.deepEqual(upcoming(cached, now), [cached[1]])
  assert.deepEqual(upcoming(cached, now + 1), [])
  assert.deepEqual(upcoming(cached, now + 86400000), [])
})

test('fresh and warm fixture lists exclude past and exact kickoffs even if upstream never starts them', async t => {
  clearFixturesCache()
  t.after(clearFixturesCache)
  let now = Date.UTC(2027, 0, 2)
  t.mock.method(Date, 'now', () => now)
  const games = [-1, 1000].map((ms,id) => ({id, team_h:1, team_a:2, status:'upcoming',
    started:false, finished:false, kickoff_time:new Date(now + ms).toISOString()}))
  let reads = 0
  t.mock.method(globalThis,'fetch',async url => {
    if (url.includes('bootstrap')) return Response.json({teams:[{id:1,name:'Arsenal'},{id:2,name:'Manchester United'}]})
    reads++
    return Response.json(games)
  })
  assert.deepEqual((await fetchUpcomingEPLFixtures()).map(f=>f.id), ['fpl:1'])
  now += 1000
  assert.deepEqual(await fetchUpcomingEPLFixtures(), [])
  assert.equal(reads,1)
  now++
  clearFixturesCache()
  assert.deepEqual(await fetchUpcomingEPLFixtures(), [])
  assert.equal(reads,2)
})
