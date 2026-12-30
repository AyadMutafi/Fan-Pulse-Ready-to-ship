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
test('editorial watchlist has 80 distinct account references, both platforms and sources',()=>{
  const {rows}=accountReport({})
  assert.equal(rows.length,80)
  assert.equal(new Set(rows.map(r=>r.name)).size,66)
  assert.equal(new Set(rows.map(r=>r.platform+r.handle.toLowerCase())).size,80)
  assert.equal(rows.filter(r=>r.platform==='Facebook').length,14)
  assert.ok(rows.every(r=>r.source.startsWith('https://')))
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
