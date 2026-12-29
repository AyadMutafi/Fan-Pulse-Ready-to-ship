import test from 'node:test'
import assert from 'node:assert/strict'
import {parseForum,scanForums} from '../scripts/supporter-forums.mjs'
import {empty,ingest,decode} from '../scripts/free-round.mjs'
const fr=(id,stamp,body)=>`<li id="post-${id}"><a href="members/name.1/" class="username"></a>
<blockquote class="messageText x">${body}<div class="messageTextEndMarker"></div></blockquote>
<a class="datePermalink"><abbr class="DateTime" data-time="${stamp}"></abbr></a>`
const es=`<article class="wbbPost message" data-object-id="34" data-object-type="com.woltlab.wbb.likeablePost" data-user-id="2">
<meta itemprop="datePublished" content="2026-12-26T13:30:00+01:00">
<div class="messageText" itemprop="text"><blockquote>Other</blockquote>Buen gol Player</div>
<footer class="messageFooter"></footer></article>`
const start=Date.parse('2026-12-26T12:30Z')
const w={id:1,start,finish:start+1000,match:s=>s.includes('Player')?'fpl-1':undefined}

test('source timestamps, nested quotes, edits and fixed HTTPS links',()=>{
  const [row]=parseForum('ForosACB',es)
  assert.equal(row.time,start)
  assert.equal(row.text,'Buen gol Player')
  assert.equal(decode('ForosACB',{...row,url:'https://example.com/'}),undefined)
  assert.equal(parseForum('ForosACB',es.replace('+01:00','')).length,0)
  assert.equal(parseForum('ForosACB',es.replace('</article>','dateModified</article>')).length,0)
  const page=fr(1,start/1000,'<aside><blockquote>Player</blockquote></aside>Bravo')
  assert.equal(parseForum('LePhoceen',page)[0].text,'Bravo')
  assert.equal(parseForum('LePhoceen',page.replace('</aside>','')).length,0)
})
test('duplicate posts, unassigned replies, exclusive cutoff and private queue',async()=>{
  const state=empty(2026,17)
  const page='data-last="1"'+fr(1,start/1000,'Bien')+fr(2,start/1000+1,'Player') .repeat(2)+fr(3,start/1000+2,'Player')
  const result=await scanForums([w],start+2000,async url=>url.includes('lephoceen')?page:
    '<woltlab-core-pagination page="1" count="1">'+es,start+2000,
    (g,k,r)=>ingest(state,g.id,k,[r],g.match,start,start+2000))
  assert.equal(result.LePhoceen.received,2)
  assert.equal(result.LePhoceen.unassigned,1)
  assert.equal(result.LePhoceen.postMatch,1)
  assert.deepEqual(state.items.map(x=>x.language),['unknown','unknown'])
  assert.equal(state.reviewOnly,true)
  assert.ok(!JSON.stringify(state).includes('Buen gol'))
})
test('source failure isolated and ambiguous games never assigned',async()=>{
  const result=await scanForums([w,w],start+2000,async url=>{
    if(url.includes('lephoceen'))throw Error('HTTP 403')
    return '<woltlab-core-pagination page="1" count="1">'+es
  },start+2000,()=>assert.fail())
  assert.equal(result.LePhoceen.error,'HTTP 403')
  assert.equal(result.ForosACB.unassigned,1)
})
