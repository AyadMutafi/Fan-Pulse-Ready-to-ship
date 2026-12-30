import test from 'node:test'
import assert from 'node:assert/strict'
import {globalPulse} from '../src/lib/global-pulse.ts'
import {buildPool} from '../src/lib/day-one.ts'
import {publishedFanWeeks} from '../src/lib/published-fan-weeks.ts'
import {seasonRanking} from '../src/lib/season-ranking.ts'
import {cleanPicks,readPicks} from '../src/lib/award-picks.ts'

const pool=buildPool(publishedFanWeeks.find(e=>e.matchweek===16),{week:16,finishes:{}},[])
const week={pool,matchweek:16,provisional:true}
test('award watch tracks published weekly results with their sources and no invented movers',()=>{
  const pulse=globalPulse([week],17)
  assert.equal(pulse.leaders.length,5)
  assert.deepEqual(pulse.provisional,[16])
  assert.deepEqual(pulse.leaders.map(p=>p.id),seasonRanking([week],16).leaders.map(p=>p.playerId))
  for(const p of pulse.leaders){
    assert.ok(p.mood)
    assert.equal(p.movement,null)
    assert.equal(p.finishes[0].url,pool.find(r=>r.playerId===p.id).evidenceUrl)
  }
  assert.deepEqual(globalPulse([week],15).leaders,[])
})
test('no incomplete race, stale provisional replacement or discovery-only proof',()=>{
  for(const url of ['https://bsky.app/profile/user/post/abc','https://example.org/test','http://reddit.com/r/test/comments/x/y','']){
    const invalid={...pool[0],evidenceUrl:url,links:[url]}
    assert.deepEqual(globalPulse([{...week,pool:[invalid,...pool.slice(1,5)]}],17).leaders,[])
  }
  const fixed={...week,provisional:false,pool:pool.slice(0,4)}
  assert.deepEqual(globalPulse([fixed,week],16).leaders,[])
  assert.deepEqual(globalPulse([week,fixed],16).leaders,[])
  assert.deepEqual(globalPulse([{...week,pool:pool.map(p=>({...p,quote:''}))}],16).leaders,[])
})
test('personal picks are separate, bounded, normalized and resilient to malformed data',()=>{
  assert.deepEqual(readPicks('{'),[[],[]])
  assert.deepEqual(readPicks('[[" Saka ","saka"],["محمد صلاح"]]'),[['Saka'],['محمد صلاح']])
  assert.deepEqual(cleanPicks(['Mbappé','Mbappe','<script>','Saka','Rodri','Kane','Messi','Ronaldo']),['Mbappé','Saka','Rodri','Kane','Messi'])
})
