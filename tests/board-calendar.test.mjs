import test from 'node:test'
import assert from 'node:assert/strict'
import {startedWeek,boardCalendar} from '../src/lib/board-calendar.ts'
import {fetchTOTW} from '../src/lib/totw-view.ts'
import {fixtureSchedule,clearFixturesCache} from '../src/lib/epl-fixtures.ts'

const game={event:18,started:true,kickoff_time:'2026-12-29T19:30:00Z'}
const now=Date.parse('2026-12-30T14:00Z')
test('started matchweek takes precedence over completed MW17 and published MW16',()=>{
  const rows=[game,{...game,event:19,started:false},{...game,event:20,kickoff_time:'2027-01-01'},
    {...game,event:34,kickoff_time:'2026-05-20'}, {...game,event:39},{...game,event:null}]
  const current=startedWeek(rows,'2026-27',now)
  assert.equal(current,18)
  assert.deepEqual(boardCalendar(0,17,current,[16]),{matchweek:18,lastWeek:18})
  assert.deepEqual(boardCalendar(14,17,current,[16]),{matchweek:14,lastWeek:18})
  assert.deepEqual(boardCalendar(0,17,0,[16]),{matchweek:17,lastWeek:17})
  assert.deepEqual(boardCalendar(0,0,0,[16]),{matchweek:16,lastWeek:16})
  assert.equal(startedWeek([{...game,started:false}],'2026-27',now),0)
})
test('both XI requests keep a current empty week, with no backward search',async t=>{
  const requests=[]
  t.mock.method(globalThis,'fetch',async url=>{
    requests.push(url)
    return Response.json({matchweek:18,hasMatchData:false,totw:null,latestFanWeek:16})
  })
  for(const type of ['totw','flops'])assert.equal((await fetchTOTW(null,type)).matchweek,18)
  assert.equal(requests.length,2)
})
test('parallel board requests share a calendar read and failed reads leave archive usable',async t=>{
  clearFixturesCache()
  t.after(clearFixturesCache)
  let count=0
  t.mock.method(globalThis,'fetch',async()=>{
    count++
    if(count===2)throw Error('offline')
    return Response.json([game])
  })
  const results=await Promise.all([fixtureSchedule(),fixtureSchedule(),fixtureSchedule()])
  assert.equal(count,1)
  assert.equal(results[0][0].event,18)
  clearFixturesCache()
  assert.deepEqual(await fixtureSchedule(),[])
})
