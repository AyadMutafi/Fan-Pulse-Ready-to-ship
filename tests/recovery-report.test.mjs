import test from 'node:test'
import {reviewRow,dashboard} from '../scripts/free-monitor.mjs'
import {observeLinks} from '../scripts/account-watch.mjs'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {auditRound,linkedOriginals,discussionSource} from '../scripts/free-evidence.mjs'
import {chunk} from '../scripts/backfill.mjs'
import {order,publishedCoverage,recover} from '../scripts/recovery-report.mjs'
import {postIdentity} from '../src/lib/fan-xi.ts'
import records from '../src/lib/mw18-whistles.json' with {type:'json'}

const start=Date.parse('2026-12-26T12:30:00Z')
const end=start+86400000
const games=[{team_h:1,team_a:2,id:161,event:17,started:true,finished:true,kickoff_time:new Date(start).toISOString()}]
const boot={teams:[{id:1,short_name:'AVL'},{id:2,short_name:'LEE'}],
  elements:['Alpha','Beta'].map((name,i)=>({id:i+1,first_name:'Test',second_name:name,web_name:name,team:1,element_type:2}))}
const rows=boot.elements.map(({id})=>({id,explain:[{fixture:161,stats:[{identifier:'minutes',value:25}]}]}))
const link=(i,handle='supporter')=>({fixture:161,url:'https://x.com/'+handle+'/status/'+(BigInt(start+i-1288834974657)<<22n)})
const state={week:17,season:2026,reviewOnly:true,originals:[]}

test('recovery keeps exact X identity, skips duplicate references and never promotes another platform',()=>{
  const original=link(1,'SomeName'),extra=link(2)
  const refs=[link(1,'somename'),extra,extra,{url:'https://www.facebook.com/example/posts/123456'}]
  const pool=linkedOriginals({...state,originals:[original],accountRefs:refs})
  assert.deepEqual(pool,[original,extra])
  assert.ok(discussionSource(link(3,'LFC').url))
  assert.ok(!discussionSource(extra.url))
  assert.equal(postIdentity('https://mastodon.social/@example/12345'),undefined)
  assert.equal(postIdentity('https://bsky.app/profile/example/post/xyz'),undefined)
})

test('audit explains every lead and strips identifiers, text and URLs from diagnostics',async()=>{
  const words=['Club defending','Alpha and Beta were good','Alpha was not good','Alpha was brilliant']
  const originals=[link(1,'LFC'),link(2),link(2),link(-1),link(3),link(4),link(5),
    link(6),link(7),{...link(8),fixture:999}]
  let calls=0
  const audit=await auditRound({...state,originals},boot,games,rows,{cutoff:end},{},async target=>{
    assert.equal(new URL(target).host,'publish.x.com')
    const url=new URL(target).searchParams.get('url')
    calls++
    if(calls===5)throw Error('HTTP 503')
    if(calls===6)return {}
    return {provider_name:'X',url,author_url:'https://x.com/supporter',html:'<p>'+words[calls-1]+'</p>'}
  },end)
  assert.deepEqual(audit.reasons,{discussionSource:1,noParticipantAlias:1,duplicate:1,outsideWindow:1,
    multipleParticipants:1,otherAttributionFailure:1,manualReview:1,readFailed:1,embedMismatch:1,missingOrInactiveFixture:1})
  assert.equal(audit.xReview,1)
  assert.equal(audit.unavailable,1)
  assert.doesNotMatch(JSON.stringify(audit),/supporter|https|Alpha|Beta|defending/)
  await assert.rejects(auditRound({...state,originals:[link(1)]},boot,games,rows,{cutoff:end},{},
    async()=>{throw Error('HTTP 429')},end),/429/)
})

test('priority covers MW1–18 once and a stale MW18 checkpoint cannot override the verified whistle',async()=>{
  assert.deepEqual(order.slice(0,2),[18,14])
  assert.deepEqual([...order].sort((a,b)=>a-b),Array.from({length:18},(_,i)=>i+1))
  assert.ok(publishedCoverage(16).storedPlayers>=5)
  assert.ok(publishedCoverage(14).storedPlayers>=3)
  assert.ok(publishedCoverage(14).distinctStoredLinks>=9)
  const fixtures=records.map(r=>({id:r.id,event:18,started:true,finished:true,team_h:r.home,team_a:r.away,
    kickoff_time:r.kickoff,team_h_score:r.score[0],team_a_score:r.score[1]}))
  const now=Math.max(...records.map(r=>Date.parse(r.end)))+1
  let calls=0
  await assert.rejects(recover({...state,week:18,timing:{cutoff:now}},{fixtures,boot,season:2026},
    async()=>{calls++},now),/window/)
  assert.equal(calls,0)
})

test('fresh pages have priority over retries while retaining earlier successes',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'fp-recover-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const checkpoint={progress:{done:['saved'],failures:{retry:1,failed:3}}}
  const jobs=['saved','retry','failed','new'].map(id=>({id}))
  const calls=[]
  for(let i=0;i<2;i++)await chunk(join(dir,'progress.json'),checkpoint,jobs,async job=>calls.push(job.id),1)
  assert.deepEqual(calls,['new','retry'])
  assert.ok(checkpoint.progress.finished)
})

test('Hermes distinguishes source exclusions and pending checks without leaking private fields',()=>{
  const candidate=link(7)
  const sample={...state,originals:[candidate,link(8,'LFC')],auditVersion:3,
    progress:{failures:{privateURL:2}},review:{version:3,signature:JSON.stringify([[161,candidate.url]]),
      results:{0:{reasons:{manualReview:1}}},progress:{failures:{}}}}
  assert.deepEqual(reviewRow(sample),[17,2,1,1,0,1,1,0])
  sample.originals.push(link(9))
  assert.deepEqual(reviewRow(sample),[17,3,1,0,2,'—',1,'—'])
  const html=dashboard([],[],end,true,null,[sample])
  assert.match(html,/Linked X originals/)
  assert.doesNotMatch(html,/privateURL|x\.com\/supporter/)
})

test('Bluesky X facets retain source spelling without tracking data and still require matching embed ownership',async()=>{
  const candidate=link(900,'MixedCase')
  const checkpoint={...state}
  const facets=[candidate.url+'?ref=private',candidate.url.toLowerCase()].map(uri=>({features:[{uri}]}))
  observeLinks(checkpoint,161,{record:{createdAt:new Date(start+1000).toISOString(),facets}},start,end)
  const originals=linkedOriginals(checkpoint)
  assert.deepEqual(originals.map(o=>o.url),[candidate.url])
  const embed={provider_name:'X',url:candidate.url,author_url:'https://x.com/other',html:'<p>Alpha was brilliant</p>'}
  const result=await auditRound({...state,originals},boot,games,rows,{cutoff:end},{},async()=>embed,end)
  assert.deepEqual(result.reasons,{embedMismatch:1})
  assert.equal(result.xReview,0)
})
