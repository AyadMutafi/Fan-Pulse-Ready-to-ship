import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chunk} from '../scripts/backfill.mjs'
import {decode} from '../scripts/free-round.mjs'
import {postIdentity} from '../src/lib/fan-xi.ts'
import {highlights,forecast,searchReviewed} from '../src/lib/density.ts'
import {publishedFanWeeks} from '../src/lib/published-fan-weeks.ts'
import {publication} from '../src/lib/publication.ts'
import {recentReports} from '../src/lib/transfer-pulse/reviewed-reports.ts'
import {daily} from '../scripts/transfer-daily.mjs'

function temp(t){
  const dir=mkdtempSync(join(tmpdir(),'fp-week-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
test('kill after two saved reads resumes at page three',async t=>{
  const file=join(temp(t),'week.json')
  const jobs=[{id:'one'},{id:'two'},{id:'three'}]
  const child=spawnSync(process.execPath,['--input-type=module','-e',
    `import {chunk} from '${new URL('../scripts/backfill.mjs',import.meta.url)}'
    await chunk(${JSON.stringify(file)},{},${JSON.stringify(jobs)},async job=>{
      if(job.id==='three')process.kill(process.pid,'SIGKILL')
    })`])
  assert.ok(child.signal==='SIGKILL'||(process.platform==='win32'&&child.status!==0))
  const state=JSON.parse(readFileSync(file))
  assert.deepEqual(state.progress.done,['one','two'])
  const called=[]
  await chunk(file,state,jobs,async job=>called.push(job.id))
  assert.deepEqual(called,['three'])
  assert.equal(state.progress.finished,true)
  console.log('Killed after two saved reads. Resumed calls',called)
})
test('source failures are bounded and remain visible',async t=>{
  const file=join(temp(t),'week.json'),state={}
  for(let i=0;i<5;i++)await chunk(file,state,[{id:'x'}],async()=>{throw Error()})
  assert.equal(state.progress.failures.x,3)
  assert.equal(state.progress.done.length,0)
})
test('federated public URI and original Bluesky feed wrappers are discovery only',()=>{
  const status={visibility:'public',account:{acct:'foo'},content:'test',uri:'https://example.org/users/foo/statuses/41'}
  assert.equal(decode('Mastodon',status).url,status.uri)
  assert.equal(decode('Mastodon',{...status,reblog:true}),undefined)
  const did='did:web:example.org'
  const post={uri:'at://'+did+'/app.bsky.feed.post/abc',author:{did},record:{text:'test'}}
  assert.ok(decode('Bluesky',{post}))
  assert.equal(decode('Bluesky',{post,reason:{}}),undefined)
  assert.equal(decode('Bluesky',{...post,author:{did:'did:web:other.example'}}),undefined)
  for(const url of [status.uri,decode('Bluesky',{post}).url])assert.equal(postIdentity(url),undefined)
})
test('past highlights are archived, current ones rotate with no future dates',()=>{
  const date='2026-12-30'
  const rows=[{date,url:'https://example.org/1'}]
  assert.equal(highlights(rows,Date.parse('2026-12-31')).archived,false)
  assert.equal(highlights(rows,Date.parse('2027-01-08')).archived,true)
  assert.equal(highlights(rows,Date.parse('2026-12-01')).threads.length,0)
})
test('no forecast for gaps, no search results without HTTPS',()=>{
  const row={text:'João Pedro',url:'https://example.org/1',playerId:'p',score:54}
  assert.equal(searchReviewed([row,{...row,url:'http://example.org'}],'joao').length,1)
  const r=[1,2,3].map(week=>({...row,week}))
  assert.equal(forecast(r,'p',4).forecast,null)
  assert.equal(forecast(r,'p',3).forecast,54)
})
test('no publication before final fixture or with insufficient evidence',()=>{
  const edition=publishedFanWeeks.find(w=>w.matchweek===16)
  const now=Date.parse('2026-12-21T22:00Z')
  const games=Array.from({length:10},(_,id)=>({id,finished:true,event:16,kickoff_time:'2026-12-21T18:00Z'}))
  const round={week:16,finishes:Object.fromEntries(games.map(g=>[g.id,'2026-12-21T20:00Z']))}
  assert.ok(publication(16,games,round,edition,now).publish.hyped.every(p=>postIdentity(p.evidenceUrl)))
  assert.equal(publication(16,games,round,{...edition,players:edition.players.slice(0,4)},now).publish,null)
  games[0].finished=false
  assert.equal(publication(16,games,round,edition,now).publish,null)
})
test('daily reads are deduplicated and dated reports stay separate from leads',async t=>{
  const dir=temp(t),now=Date.parse('2026-12-31')
  let calls=0
  const load=async url=>{
    calls++
    if(url.endsWith('12040'))return '<item>transfer<link>https://www.skysports.com/football/fixture</link></item>'
    if(url.endsWith('/calciomercato/'))return '<a href="/calciomercato/sample-123">'
    return '"datePublished":"2026-12-29T20:00:00Z"'
  }
  const report=await daily(dir,load,now)
  await daily(dir,load,now)
  assert.equal(calls,3)
  assert.equal(report.links.some(r=>r.url.endsWith('fixture')),false)
  const cards=recentReports('active',now)
  assert.ok(cards.length>=15)
  assert.ok(cards.every(c=>Date.parse(c.date)<=now&&[1,2].includes(c.tier)))
  assert.equal(new Set(cards.map(c=>c.url)).size,cards.length)
})
