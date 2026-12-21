import assert from 'node:assert/strict'
import test from 'node:test'
import { checkedEditions, publishedEplWeeks, seasonLeaders, weeklyXI } from '../src/lib/epl-weekly-editions.ts'
import { weeklyMood } from '../src/lib/totw-view.ts'

const assessment = (id, sentiment, matchRating, xi) => ({
  playerId: id, name: id, clubCode: 'ARS', position: 'GK',
  evidenceUrl: 'https://example.org/evidence', sentiment, matchRating, playerPosts: 2, xi,
})
const week = (matchweek, players) => ({ matchweek, publishedAt: '2026-12-12T09:00:00Z', players })
test('published editions have unique assessed rows, rating inputs and XI slots', () => {
  checkedEditions(publishedEplWeeks)
  const row = assessment('a', 0, 10000, { type: 'flops', slot: 0 })
  assert.throws(() => checkedEditions([week(1,[row,row])]))
  assert.throws(() => checkedEditions([week(1,[row]), week(1,[])]))
  assert.throws(() => checkedEditions([week(1,[row,{...row,playerId:'b'}])]))
  assert.throws(() => checkedEditions([week(1,[{...row,sentiment:-1}])]))
  assert.throws(() => checkedEditions([week(1,[{...row,evidenceUrl:''}])]))
})
test('totals accumulate; the emoji averages assessed composite scores; ties survive fifth place', () => {
  const releases = [week(2,[assessment('a',0,10000)]), week(1,[
    assessment('a',10000,10000), assessment('b',10000,0), assessment('c',0,10000),
    assessment('d',2000,0), assessment('e',1000,0), assessment('f',1000,0), assessment('g',0,0),
  ])]
  const rows = seasonLeaders(releases)
  assert.deepEqual(rows.map(r => [r.player.name,r.rank]), [['a',1],['b',2],['c',3],['d',4],['e',5],['f',5]])
  assert.equal(rows[0].ratingScore,65)
  assert.equal(rows[1].weeks,1)
  assert.deepEqual(seasonLeaders([]),[])
})
test('weighted editions cannot populate a social XI', () => {
  const edition=week(1,[assessment('a',0,5000,{type:'flops',slot:0}),assessment('b',9000,null,{type:'totw',slot:0})])
  assert.deepEqual(seasonLeaders([edition]).map(row => row.player.playerId),['a'])
  assert.deepEqual(weeklyXI(edition,'flops'),[])
  assert.deepEqual(weeklyXI(edition,'totw'),[])
  assert.equal(weeklyMood({sentiment:90}),undefined)
  assert.equal(weeklyMood({sentiment:null,evidenceUrl:'https://example.org/evidence'}),undefined)
})

test('average order matches emoji scores even with uneven coverage and exact ties', () => {
  const a = assessment('a', 7000, 7000)
  const b = assessment('b', 9900, 9900)
  const c = assessment('c', 7000, 7000)
  const editions = [week(1, [a, b, c]), week(2, [a])]
  const order = mode => seasonLeaders(editions, mode).map(r => [r.player.playerId, r.rank])
  assert.deepEqual(order('average'), [['b', 1], ['a', 2], ['c', 2]])
  assert.deepEqual(order('total'), [['a', 1], ['b', 2], ['c', 3]])
})
