import assert from 'node:assert/strict'
import test from 'node:test'
import { verifyX, whistle } from '../scripts/recover-history.mjs'
import { replayHistory } from '../src/lib/history-replay.ts'
import { homeBoards } from '../src/lib/home-boards.ts'
import { seasonRanking } from '../src/lib/season-ranking.ts'
import { completeFanXI } from '../src/lib/totw-view.ts'
import { publishedFanWeeks } from '../src/lib/published-fan-weeks.ts'
import { decodeSnowflakeDate } from '../src/lib/validate-x-url.ts'
import inputs from '../src/lib/recovered-weeks.json' with { type:'json' }
import audit from '../docs/research/history-audit.json' with {type:'json'}

test('all fifteen cutoffs use ten explicit FT events plus 24 hours',()=>{
  assert.deepEqual(audit.map(r=>r.week),Array.from({length:15},(_,i)=>i+1))
  assert.equal(new Set(audit.flatMap(r=>Object.values(r.espn))).size,150)
  for(const row of audit){
    assert.equal(Object.keys(row.finishes).length,10)
    assert.deepEqual(Object.keys(row.finishes),Object.keys(row.espn))
    assert.equal(Date.parse(row.cutoff),Math.max(...Object.values(row.finishes).map(Date.parse))+86400000)
  }
})
test('FT requires the right league, clubs, kickoff, score and unique final event',()=>{
  const teams=[{id:1,name:'Arsenal'},{id:2,name:'Coventry City'}]
  const game={team_h:1,team_a:2,team_h_score:3,team_a_score:0,kickoff_time:'2026-08-21T19:00:00Z',finished:true}
  const c={date:game.kickoff_time,status:{type:{name:'STATUS_FULL_TIME',completed:true}},
    competitors:teams.map((t,i)=>({homeAway:i?'away':'home',team:{displayName:t.name},score:i?'0':'3'}))}
  const event={type:{type:'end-regular-time'},period:{number:2},wallclock:'2026-08-21T20:52:09Z'}
  const data={header:{league:{slug:'eng.1'},competitions:[c]},wallclockAvailable:true,keyEvents:[event]}
  assert.equal(whistle(game,teams,data),event.wallclock)
  assert.equal(whistle(game,teams,{...data,keyEvents:[event,event]}),null)
  assert.equal(whistle({...game,team_a_score:1},teams,data),null)
  assert.equal(whistle(game,teams,{...data,wallclockAvailable:false}),null)
})
test('X URL, account, exact excerpt and exclusive cutoff must agree',()=>{
  const post=inputs[0].edition.players[0].posts[0]
  const time=decodeSnowflakeDate(post.url.split('/').pop()).getTime()
  const embed={url:post.url,author_url:post.url.split('/status/')[0],provider_name:'X',html:'<p>'+post.excerpt+'</p>'}
  const row={url:post.url,label:'positive',date:new Date(time).toISOString().slice(0,10)}
  const span={start:time,end:time+1}
  assert.ok(verifyX(row,embed,span,post.excerpt))
  assert.equal(verifyX(row,embed,{...span,end:time},post.excerpt),undefined)
  assert.equal(verifyX(row,{...embed,author_url:'other'},span,post.excerpt),undefined)
  assert.equal(verifyX(row,embed,span,'missing text'),undefined)
})
test('sparse weeks expose only source links and cannot win season points',()=>{
  for(const {edition,round} of inputs) {
    const result=replayHistory(edition,round)
    const row=audit.find(r=>r.week===round.week)
    assert.equal(result.sources.length,row.eligible)
    assert.equal(result.totw.length,row.totw)
    assert.equal(result.flops.length,row.flops)
    assert.equal(homeBoards(result.pool).hyped.length,row.top)
    if(row.eligible<5) assert.deepEqual(seasonRanking([result],15).leaders,[])
    assert.equal(replayHistory(edition,{...round,finishes:{}}),null)
  }
})
test('complete evidence flows to both distinct XIs and Top 5 through existing selectors',()=>{
  const edition=publishedFanWeeks.find(e=>e.matchweek===16)
  // Synthetic time window for selection logic only. No historical output written.
  const end=Date.parse('2026-12-24T20:00:00Z')
  const round={week:15,finishes:Object.fromEntries(Array.from({length:10},(_,i)=>[i,new Date(end).toISOString()]))}
  const replay=replayHistory({...edition,matchweek:15,publishedAt:new Date(end+86400000).toISOString()},round)
  assert.equal(homeBoards(replay.pool).hyped.length,5)
  assert.ok(completeFanXI(replay.totw) && completeFanXI(replay.flops))
  assert.equal(new Set([...replay.totw,...replay.flops].map(p=>p.playerId)).size,22)
})
