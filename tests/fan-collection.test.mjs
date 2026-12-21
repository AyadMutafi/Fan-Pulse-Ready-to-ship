import test from 'node:test'
import assert from 'node:assert/strict'
import { schedule, collect, assess } from '../src/lib/player-collection.ts'
import { publicSources, reporterCount } from '../src/lib/transfer-pulse/public-sources.ts'
import { sanitizeXPostUrlBatch } from '../src/lib/validate-x-url.ts'
import { fetchUpcomingEPLFixtures, clearFixturesCache } from '../src/lib/epl-fixtures.ts'

const day = 86400000
const iso = n => new Date(n).toISOString()
const id = n => String(BigInt(n - 1288834974657) << 22n)
const t = Date.UTC(2026, 10, 7, 12)
const a = { kickoff: iso(t), fullTime: iso(t + 7200000), minutes: 80, playerId: '10',
  name: 'Test Player', clubCode: 'BRE', matchweek: 10, fixtureId: '1', frozenAt: iso(t - day) }
const [first, second] = schedule(a)
const run = (w, request) => collect(w, 'mock', request, t + day * 2)
const page = (data = [], token) => Response.json({ data, meta: { result_count: data.length, next_token: token } })
const rows = Array.from({length:20}, (_,i) => ({
  id:id(t+i), author_id:String(1+i%10), created_at:iso(t+i), text:'fixture opinion ' + i,
}))

test('pagination, replay, two distinct posts, review and real zero', async () => {
  let calls = 0
  const one = await run(first, async url => {
    calls++
    return new URL(url).searchParams.has('next_token') ? page(rows.slice(9)) : page(rows.slice(0,10),'next')
  })
  assert.equal(calls, 2)
  assert.equal(one.posts.length,20)
  const two = await run(second, async () => page())
  const labels = Object.fromEntries(rows.map(r => [r.id, -1]))
  const score = (slots, votes=labels, cleared=true, now=t+3*day) => assess(a,slots,votes,cleared,now).sentiment
  assert.equal(score([one,two]),0)
  assert.equal(score([two,one]),0)
  assert.equal(score([one]),0)
  assert.equal(score([one,two],labels,false),null)
  assert.equal(score([one,two],labels,true,t+2*day),null)
  assert.equal(score([one,two],{}),null)
  assert.equal(score([one,two],{...labels,[rows[0].id]:'exclude'}),0)
  for (const field of ['author','fingerprint']) {
    const posts = one.posts.map(p => ({...p,[field]:'1'}))
    assert.equal(score([{...one,posts},two]),field === 'author' ? 0 : null)
  }
  assert.equal(score([{...one, posts:one.posts.slice(0,1)}]),null)
  assert.equal(score([{...one, posts:one.posts.slice(0,2)}]),0)
  const extra = Array.from({length:6},(_,i)=>({...one.posts[0],id:'extra'+i,url:'extra'+i,fingerprint:'extra'+i,at:iso(t+200+i)}))
  const result = assess(a,[{...one,posts:[...one.posts,...extra]},two],
    {...labels,...Object.fromEntries(extra.map(p=>[p.id,1]))},true,t+3*day)
  assert.equal(result.retained.length,21)
  assert.equal(result.sentiment,333)
})

test('failed, partial, truncated, out-of-window or premature searches never complete', async () => {
  await assert.rejects(run(first,async()=>new Response(null,{status:429})))
  await assert.rejects(run(first,async()=>Response.json({errors:[{}]})))
  await assert.rejects(run(first,async()=>page([], 'more')))
  await assert.rejects(run(second,async()=>page(rows)))
  await assert.rejects(collect(first,'mock',async()=>page(),t))
  assert.throws(()=>schedule({...a,minutes:0}))
})

test('malformed X paths, seeds, mismatched authors and unreviewed reports stay private',()=>{
  const url='https://x.com/David_Ornstein/status/'+id(Date.now()-day)
  const bad=['https://x.com/David_Ornstein/status/barcola-liv-2026',url+'x','javascript:void(0)',
    'https://twitter.com/name/status/2059000000125056427','https://mobile.x.com/name/status/abc']
  assert.deepEqual(sanitizeXPostUrlBatch(bad),bad.map(()=>null))
  const source={url,journalistHandle:'David_Ornstein',tier:1}
  assert.deepEqual(publicSources([source]),[])
  assert.equal(publicSources([source],new Set([url])).length,1)
  assert.equal(publicSources([{...source,journalistHandle:'FabrizioRomano'}],new Set([url])).length,0)
  assert.equal(reporterCount([source,source]),1)
})

test('five old unresolved games cannot displace future fixtures or exhaust a smaller cached list',async ctx=>{
  clearFixturesCache()
  const now=Date.now()
  const fixtures=Array.from({length:14},(_,i)=>({id:i,team_h:1,team_a:2,kickoff_time:iso(now+(i-4.5)*60000)}))
  ctx.mock.method(globalThis,'fetch',async url=>Response.json(url.includes('bootstrap')?
    {teams:[{id:1,name:'Arsenal'},{id:2,name:'Manchester United'}]}:fixtures))
  assert.equal((await fetchUpcomingEPLFixtures(1))[0].id,'fpl:5')
  ctx.mock.method(Date,'now',()=>now+60000)
  // Cross kickoff inside the same cache lifetime.
  const list=await fetchUpcomingEPLFixtures(8)
  assert.equal(list.length,8)
  assert.equal(list[0].id,'fpl:6')
  clearFixturesCache()
})

import { completeFanXI } from '../src/lib/totw-view.ts'
test('a fan pitch requires eleven distinct evidenced players, with zero eligible', () => {
  const players = Array.from({length:11},(_,order)=>({order,playerName:'Name '+order,teamCode:'ARS',
    evidenceUrl:'https://www.reddit.com/r/test/comments/abc/test/id'+order, sentiment:order*10,quote:'test excerpt',playerPosts:2}))
  assert.equal(completeFanXI(players),true)
  assert.equal(completeFanXI(players.slice(1)),false)
  for (const override of [{order:1},{order:11},{playerName:'Name 1'},{sentiment:null},{quote:''},{evidenceUrl:''}])
    assert.equal(completeFanXI([{...players[0],...override},...players.slice(1)]),false)
})

import { probe, batch } from '../scripts/x-pilot.mjs'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
test('one probe page only, no automatic follow-up or missing-token request', async () => {
  let calls = 0
  const request = async url => {
    calls++
    assert.equal(new URL(url).searchParams.get('max_results'),'10')
    return page(rows.slice(0,10),'more')
  }
  await assert.rejects(probe('', request))
  assert.equal(await probe('mock',request),10)
  assert.equal(calls,1)
  await assert.rejects(probe('mock',async()=>new Response(null,{status:403})),/403/)
})
test('Hermes runs resume completed slots and persist the request budget',async ctx=>{
  const dir=mkdtempSync(join(tmpdir(),'fan-test-'))
  ctx.after(()=>rmSync(dir,{recursive:true,force:true}))
  writeFileSync(join(dir,'one.assignment'),JSON.stringify(a))
  let calls=0
  const request=async()=>{calls++;return page()}
  const run=limit=>batch(dir,'mock',limit,request,t+2*day)
  await assert.rejects(run(0))
  await assert.rejects(run(1),/cap reached/)
  await assert.rejects(run(1),/cap reached/)
  assert.equal(calls,1)
  assert.equal((await run(2)).completed,1)
  assert.equal((await run(2)).completed,0)
  assert.equal(calls,2)
})

import { reviewedCandidate } from '../src/lib/player-collection.ts'
test('only cleared matching excerpts leave the collection worker',async()=>{
  const posts=rows.slice(0,2)
  const slots=[await run(first,async()=>page(posts)),await run(second,async()=>page())]
  const review={position:'FW',decisions:Object.fromEntries(posts.map(r=>[r.id,1])),
    quotes:{[posts[0].id]:{original:posts[0].text,excerpt:'fixture opinion'}}}
  const exportRow=cleared=>reviewedCandidate(a,slots,review,cleared,t+3*day)
  assert.equal(exportRow(false),null)
  assert.equal(exportRow(true).posts.length,2)
  assert.equal(exportRow(true).posts[0].excerpt,'fixture opinion')
  assert.equal(exportRow(true).posts[0].original,undefined)
  review.quotes[posts[0].id].original='a different fixture opinion'
  assert.throws(()=>exportRow(true),/Quote/)
})
