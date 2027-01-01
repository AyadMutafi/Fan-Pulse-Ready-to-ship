import test from 'node:test'
import assert from 'node:assert/strict'
import {configured,visitorEvent} from '../src/lib/visitor-events.ts'
import {defaultWeek,pipelineStatus} from '../src/lib/week-status.ts'

test('the latest ranked default never overrides an explicit selection',()=>{
  assert.equal(defaultWeek(0,18,[16]),16)
  assert.equal(defaultWeek(18,18,[16]),18)
  assert.equal(defaultWeek(14,18,[16]),14)
  assert.equal(defaultWeek(0,18,[]),18)
})

test('scan fields distinguish missing and zero without changing archive or ranking status',()=>{
  const history={lastWeek:4,coverage:{2:3},available:[3]}
  const scan='2026-12-30T07:36:41.986Z'
  const [latest,ranked,partial,old]=pipelineStatus(history,[],{
    1:{archived:true,scannedLinks:2},2:{originals:0,anchors:0},
    4:{candidates:487,originals:119,anchors:117,lastSuccessfulScan:scan}
  },Date.now()).weeks
  assert.equal(old.state,'archive')
  assert.equal(old.originals,null)
  assert.equal(ranked.state,'ranked')
  assert.equal(partial.verifiedPlayers,3)
  assert.equal(partial.originals,0)
  assert.equal(partial.candidates,null)
  assert.deepEqual([latest.candidates,latest.originals,latest.anchors,latest.verifiedPlayers,latest.lastSuccessfulScan],
    [487,119,117,0,scan])
})

test('only categorical visitor events reach the relay',()=>{
  for(const section of ['home','transfers','sentiments','totw','fpl'])
    for(const name of ['section_view','deep_link_landing','source_link_click'])
      assert.deepEqual(visitorEvent(name,section),{name,url:'/'+section})
  for(const meter of ['heat','fair'])
    assert.deepEqual(visitorEvent('vote_cast',meter),{name:'vote_cast',url:'/'+meter})
  for(const raw of ['#totw','/home?session=1','player name','https://example.org','__proto__','fair'])
    assert.equal(visitorEvent('deep_link_landing',raw),undefined)
  assert.equal(visitorEvent('vote_cast','yes'),undefined)
  assert.equal(visitorEvent('constructor','totw'),undefined)
  assert.equal(configured(undefined),false)
  assert.equal(configured('site'),false)
})
