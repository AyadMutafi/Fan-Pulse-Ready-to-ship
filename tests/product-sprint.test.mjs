import {test} from 'node:test'
import assert from 'node:assert/strict'
import {confirmed18,confirmedFixtures} from '../src/lib/verified-finish.ts'
import rows from '../src/lib/mw18-whistles.json' with {type:'json'}
import receipts from '../src/lib/scan-receipts.json' with {type:'json'}
import {validReceipt} from '../src/lib/poll-receipt.ts'
import {pipelineStatus,topFiveGap} from '../src/lib/week-status.ts'
import {deadline} from '../src/lib/day-one.ts'
const games=rows.map(r=>({id:r.id,event:18,team_h:r.home,team_a:r.away,team_h_score:r.score[0],
  team_a_score:r.score[1],started:true,finished:false,finished_provisional:true,kickoff_time:r.kickoff}))
const end=Date.parse('2026-12-30T22:17:45Z')
test('MW18 full-time evidence survives delayed FPL points settlement but requires exact fixtures',()=>{
  const result=confirmedFixtures(games,end)
  assert.ok(result.every(g=>g.finished))
  assert.equal(deadline(confirmed18(games,end),result),end+86400000)
  assert.equal(confirmed18(games,end-1),null)
  assert.equal(confirmed18(games.slice(1),end),null)
  for(const patch of [{id:999},{team_h_score:99},{team_a:0},{finished_provisional:false},{kickoff_time:null}]){
    assert.equal(confirmed18([{...games[0],...patch},...games.slice(1)],end),null)
  }
})
test('Finished MW18 reports the Top 5 evidence deficit and preserves MW16',()=>{
  const history={lastWeek:18,available:[16],coverage:{14:3}}
  const {weeks}=pipelineStatus(history,games,receipts.weeks,end)
  assert.equal(weeks[0].active,false)
  assert.equal(Date.parse(weeks[0].finishedAt),end)
  assert.match(topFiveGap({...history,weeks},18),/5 more needed/)
  assert.match(topFiveGap({...history,weeks},14),/2 more needed/)
  assert.equal(topFiveGap({...history,weeks},16),null)
})
test('Meter receipts require consistent integer counts, a real choice and a 21 day lifetime',()=>{
  const receipt={vote:'yes',counts:[1,0,1],total:2,time:end}
  assert.ok(validReceipt(receipt,end))
  assert.ok(!validReceipt(receipt,end+21*86400000))
  for(const change of [{time:end+1},{time:'invalid'},{vote:'mixed'},{counts:[2]},{total:3},{counts:[3,-1,0]}])
    assert.ok(!validReceipt({...receipt,...change},end))
})

import {pageJobs} from '../scripts/backfill.mjs'
test('Expanded archive keeps existing job IDs and adds both clubs without duplicate tags',()=>{
  const g={id:1,start:end-3600000,tags:['ARSFUL','COYG','FFC']}
  const jobs=pageJobs([g],end)
  assert.equal(jobs.length,15)
  assert.equal(new Set(jobs.map(j=>j.id)).size,15)
  assert.deepEqual(jobs.map(j=>j.id).slice(0,5),pageJobs([{...g,tags:['ARSFUL']}],end).map(j=>j.id))
  assert.equal(pageJobs([{...g,tags:['ARSFUL','COYG','COYG']}],end).length,10)
})
