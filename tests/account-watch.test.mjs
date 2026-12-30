import test from 'node:test'
import assert from 'node:assert/strict'
import {reference,accountReport,observeLinks,watchedX} from '../scripts/account-watch.mjs'
import {empty,ingest} from '../scripts/free-round.mjs'
import {dashboard} from '../scripts/free-monitor.mjs'
import {fingerprint} from '../scripts/candidate-audit.mjs'
import {postIdentity} from '../src/lib/fan-xi.ts'
const start=Date.parse('2026-12-29T19:30:00Z'),end=start+7200000
const id=BigInt(start+1000-1288834974657)<<22n
const fb='https://www.facebook.com/AFTVMedia/posts/123456?comment_id=123'
const status='https://x.com/GNev2/status/'+id
const post={visibility:'public',content:'<a href="'+fb+'">context</a>',created_at:new Date(start+2000).toISOString(),account:{acct:'test'}}
test('editorial watchlist has 80 distinct identities, both platforms and sources',()=>{
  const {rows}=accountReport({})
  assert.equal(rows.length,80)
  assert.equal(new Set(rows.map(r=>r.name.toLowerCase())).size,80)
  const profiles=rows.flatMap(r=>Object.entries(r.profiles).map(([k,v])=>k+'/'+v.handle.toLowerCase()))
  assert.equal(new Set(profiles).size,profiles.length)
  assert.equal(rows.filter(r=>r.profiles.Facebook).length,18)
  assert.equal(rows.filter(r=>r.profiles.X).length,77)
  assert.equal(rows.filter(r=>r.profiles.YouTube).length,17)
  assert.ok(rows.every(r=>Object.values(r.profiles).every(p=>p.source.startsWith('https://'))))
  assert.ok(watchedX('gNEV2'))
  assert.equal(postIdentity(fb),undefined)
})
test('watch matches are private, time bounded, deduplicated and separate from evidence',()=>{
  const s={...empty(2026,18),pending:[]},before=fingerprint(s)
  for(const change of [{sensitive:true},{visibility:'private'},{edited_at:'y'},{created_at:new Date(end).toISOString()}])
    observeLinks(s,180,{...post,...change},start,end)
  assert.equal(accountReport(s).matched,0)
  observeLinks(s,180,post,start,end)
  observeLinks(s,180,{...post,content:fb.replace('www.','m.')},start,end)
  observeLinks(s,180,{record:{createdAt:post.created_at,facets:[{features:[{uri:status}]}]}},start,end)
  s.originals.push({url:status,fixture:180})
  assert.equal(accountReport(s).matched,2)
  assert.equal(fingerprint(s),before)
  assert.equal(s.items.length,0)
  assert.ok(!JSON.stringify(s.accountRefs).includes('comment_id'))
  assert.ok(!dashboard([s],[],end,true).includes('AFTVMedia'))
  assert.ok(dashboard([s],[],end,false).includes('AFTVMedia'))
})
test('repeated handles get a review suggestion only after two distinct posts',()=>{
  const s=empty(2026,18)
  const link=status.replace('GNev2','example')
  ingest(s,180,'Mastodon',[{...post,content:link},{...post,content:link}],()=>null,start,end)
  assert.deepEqual(accountReport(s).suggestions,[])
  observeLinks(s,180,{...post,content:link.replace(String(id),String(id+1n))},start,end)
  assert.deepEqual(accountReport(s).suggestions,[['X','example',2]])
  assert.equal(watchedX('example'),false)
  for(const url of ['https://facebook.com.evil.com/AFTVMedia/posts/123456','https://facebook.com/groups/posts/123456','https://x.com/i/status/'+id,'https://x.com@invalid.com/foo/status/'+id])
    assert.equal(reference(url),undefined)
})

import {tagsIn,liveItems,fixtureTag} from '../scripts/live-discussions.mjs'
test('only a fresh original in an active fixture with a participating player and exact tag is current',()=>{
  const game={id:180,start,active:true,tags:['totbha','premierleague']}
  assert.equal(fixtureTag('TOT','BHA'),'TOTBHA')
  const now=start+3600000
  const s={currentGames:[game],checked:now,players:[{fixture:180,id:'p'}]}
  const item={fixture:180,player:'p',tags:tagsIn('Great! #TOTBHA #PremierLeague'),time:now-3000}
  const older={...item,time:now-6000}
  s.items=[older,item,...[{time:now-365*86400000},{time:now-900000},{time:now+1},{fixture:176},{player:'bench'},{tags:tagsIn('#TOTBHAold')}].map(p=>({...item,...p}))]
  assert.deepEqual(liveItems(s,now),[item,older])
  assert.deepEqual(liveItems(s,now+900000),[])
  game.active=false
  assert.deepEqual(liveItems(s,now),[])
})
test('creator priority expires and a profile across platforms appears once',()=>{
  const s={originals:[{url:'https://x.com/AFTVMedia/status/'+id}],accountRefs:[{url:fb}]}
  const r=accountReport(s,Date.parse('2026-12-30T12:00Z'))
  assert.equal(r.rows.filter(a=>a.recent).length,17)
  assert.equal(r.rows.filter(a=>a.name==='AFTV').length,1)
  assert.equal(r.rows.find(a=>a.name==='AFTV').count,2)
  assert.equal(accountReport(s,Date.parse('2027-01-10T00:00Z')).rows.some(a=>a.recent),false)
})
import {creatorMentions} from '../scripts/live-discussions.mjs'
test('X commentary requires a fresh matching original and named participant, never a repost timestamp',async()=>{
  const s={...empty(2026,18),currentGames:[{id:180,active:true,start}],players:[{fixture:180,id:'p'}]}
  const now=start+600000
  const old=BigInt(start-365*86400000-1288834974657)<<22n
  s.originals=[status,status,status.replace(String(id),String(old)),fb].map(url=>({url,fixture:180,observed:now}))
  let reads=0
  const work=[{id:180,match:text=>text.includes('Alpha')?'p':null}]
  const run=patch=>creatorMentions(s,work,now,async u=>{
    reads++
    assert.equal(new URL(u).hostname,'publish.x.com')
    return {provider_name:'X',url:status,author_url:'https://x.com/GNev2',html:'<p>Alpha</p>',...patch}
  },async()=>{})
  assert.equal((await run({})).length,1)
  assert.equal(reads,1)
  for(const patch of [{url:fb},{author_url:'https://x.com/other'},{html:'<p>Great match</p>'}]){
    assert.deepEqual(await run(patch),[])
  }
  assert.equal(s.items.length,0)
  s.currentGames[0].active=false
  assert.deepEqual(await run({}),[])
  assert.equal(reads,4)
})
