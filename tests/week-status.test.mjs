import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pipelineStatus, defaultWeek, orderedWeeks} from '../src/lib/week-status.ts'
import {receipt} from '../scripts/scan-receipts.mjs'

const receipts=JSON.parse(readFileSync(new URL('../src/lib/scan-receipts.json',import.meta.url))).weeks
const history={lastWeek:18,available:[16],coverage:{2:1,4:1,7:1,9:1,11:1,13:1,14:3}}
const games=[{event:18,started:true,finished:false}]
const ft=Date.parse(receipts[17].finishedAt)
test('Latest ranked opens by default and never overrides a requested week',()=>{
  assert.equal(defaultWeek(0,18,[16]),16)
  assert.equal(defaultWeek(0,18,[17,16]),17)
  assert.equal(defaultWeek(0,18,[]),18)
  assert.equal(defaultWeek(18,18,[16]),18)
})
test('Coverage wins over archive and live fixtures take precedence over leads',()=>{
  const result=pipelineStatus(history,games,receipts,ft+48*3600000)
  assert.equal(result.rankedWeekCount,1)
  const rows=orderedWeeks(result.weeks)
  assert.deepEqual(rows.map(r=>r.week),[16,14,13,11,9,7,4,2,18,17,15,12,10,8,6,5,3,1])
  assert.deepEqual(rows.slice(8,11).map(r=>r.state),['current','review','archive'])
  assert.equal(rows[0].lastSuccessfulScan,null)
  assert.equal(rows[9].alert,null)
  assert.equal(pipelineStatus(history,games,receipts,ft+48*3600000+1).weeks[1].alert,'unranked-over-48h')
  assert.equal(pipelineStatus({...history,available:[17,16]},games,receipts,ft+50*3600000).weeks[1].alert,null)
})
test('Missing timing triggers an alert without inventing a final whistle',()=>{
  const row=pipelineStatus(history,[{...games[0],finished:true}],{},ft).weeks[0]
  assert.equal(row.alert,'missing-finish-time')
  assert.equal(row.state,'unknown')
  assert.equal(row.active,false)
})
test('Partial samples preserve the previous success and never expose posts',()=>{
  const s={season:2026,week:17,reviewOnly:true,checked:2000,items:[{url:'private'}],sources:{Mastodon:{ok:1,failed:1,lastSuccess:2000}}}
  const old=new Date(1000).toISOString()
  assert.equal(receipt(s,{lastSuccessfulScan:old}).lastSuccessfulScan,old)
  assert.equal(JSON.stringify(receipt(s)).includes('private'),false)
  assert.throws(()=>receipt(s,{lastAttempt:new Date(3000).toISOString()}))
})

import {checkPipeline} from '../scripts/check-pipeline.mjs'
test('Independent heartbeat flags overdue MW17 and retains historic alerts in API',()=>{
  const result=pipelineStatus(history,games,receipts,ft+49*3600000)
  assert.deepEqual(checkPipeline(result),['MW17 unranked-over-48h'])
  assert.equal(result.alerts.length,16)
  assert.throws(()=>checkPipeline({}))
  assert.deepEqual(checkPipeline(pipelineStatus({...history,available:[17,16]},games,receipts,ft+49*3600000)),[])
})
