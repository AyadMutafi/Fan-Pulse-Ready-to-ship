import test from 'node:test'
import assert from 'node:assert/strict'
import { seasonRanking } from '../src/lib/season-ranking.ts'
import { homeBoards } from '../src/lib/home-boards.ts'
import { publishedFanWeeks } from '../src/lib/published-fan-weeks.ts'
import { provisionalBoards } from '../src/lib/day-one.ts'
import { completeFanXI, fetchTOTW } from '../src/lib/totw-view.ts'

const player = (id,P) => ({
  playerId:id, playerName:id, teamCode:'ARS', position:'MF',
  stats:{P,T:10,raw:P*10,epl:null}, evidenceUrl:'https://example.org/'+id,
})
const first = {matchweek:1, provisional:false, pool:['a','b','c','d','e','f'].map((id,i)=>player(id,10-i))}
const third = {matchweek:3, provisional:true, pool:[player('b',10), player('a',2)]}
test('season equals the sum of weekly Most Hyped finishes through the selected week', () => {
  const weekly = homeBoards(first.pool).hyped
  const early = seasonRanking([third, first],2)
  assert.deepEqual(early.leaders.map(p=>p.playerId),weekly.map(p=>p.playerId))
  assert.deepEqual(early.counted,[1])
  const season = seasonRanking([third,first,third],3)
  assert.deepEqual(season.live,[3])
  assert.deepEqual(season.counted,[1,3])
  assert.equal(season.leaders[0].playerId,'b')
  assert.equal(season.leaders[0].total,weekly[1].composite*100+homeBoards(third.pool).hyped[0].composite*100)
  assert.deepEqual(season.leaders[0].results.map(r=>r.rank),[2,1])
  assert.equal(season.leaders.some(p=>p.playerId==='f'),false)
})
test('locks override live results, unavailable evidence awards no points',()=>{
  const lock={...first,matchweek:3}
  assert.deepEqual(seasonRanking([lock,third],3),seasonRanking([third,lock],3))
  assert.deepEqual(seasonRanking([lock,third],3).live,[])
  assert.deepEqual(seasonRanking([{...first,pool:[{...player('a',10),evidenceUrl:''}]}],1).counted,[])
})
test('reviewed MW16 produces matching rankings and two evidenced XIs',()=>{
  const edition=publishedFanWeeks.find(e=>e.matchweek===16)
  const round=provisionalBoards(edition,{week:16,finishes:{}},[],Date.now())
  assert.ok(completeFanXI(round.totw))
  assert.ok(completeFanXI(round.flops))
  assert.deepEqual(seasonRanking([round],16).leaders.map(p=>p.playerId),homeBoards(round.pool).hyped.map(p=>p.playerId))
})
test('explicit empty weeks never silently switch to another week',async t=>{
  t.mock.method(globalThis,'fetch',async url=>{
    assert.match(url,/matchweek=3&type=(totw|flops)/)
    return Response.json({matchweek:3,totw:null,hasMatchData:false})
  })
  for(const type of ['totw','flops']) assert.equal((await fetchTOTW(3,type)).matchweek,3)
})
