import test from 'node:test'
import assert from 'node:assert/strict'
import {clubReplies,italianReplies} from '../scripts/club-replies.mjs'
import {decode,empty,ingest} from '../scripts/free-round.mjs'
const start=Date.parse('2026-12-26T12:30Z')
const game={codes:['ARS','CHE'],id:4,start,finish:start+500,match:s=>s.includes('Player')?'fpl-1':null}
const italy=(id,text)=>`data-content="post-${id}" data-user-id="2" message-attribution-main <time data-time="${start/1000}"><div class="bbWrapper">${text}</div><div class="js-selectToQuoteEnd"></div></article>`
test('Italy excludes opener even if malformed, edits and quoted names',()=>{
  const page=italy(1,'Player')+italy(2,'<blockquote>Player</blockquote>Bravo')+italy(3,'message-lastEdit')
  const [row]=italianReplies(page)
  assert.equal(row.text,'Bravo')
  assert.equal(italianReplies(page).length,1)
  assert.equal(italianReplies(italy(1,'')+italy(2,'Bravo')).length,1)
  assert.equal(decode('MilanWorld',{...row,url:'https://example.org/'}),undefined)
})
test('language routing, foreign parents, self replies, duplicates and exclusive cutoff',async()=>{
  function post(id,lang,offset=0,letter='a'){
    const did='did:plc:'+letter.repeat(24)
    return {uri:'at://'+did+'/app.bsky.feed.post/'+id,author:{did,handle:'arseblog.com'},
      record:{createdAt:new Date(start+offset).toISOString(),langs:[lang],text:'Player '+lang}}
  }
  const root={...post('root','en'),replyCount:9}
  const reply=(p,uri=root.uri)=>({post:{...p,record:{...p.record,reply:{parent:{uri}}}}})
  const es=reply(post('one','es',500,'b'))
  const state=empty(2026,17)
  const s=await clubReplies([game],start+1000,async url=>{
    if(url.includes('mastodon.social'))return [{visibility:'public',url:'https://mastodon.social/@fan/123',language:'ar',
      content:'Player رائع',created_at:new Date(start).toISOString(),account:{acct:'fan'}}]
    if(url.includes('milanworld'))throw Error('HTTP 403')
    if(url.includes('getPostThread'))return {thread:{post:root,replies:[es,es,reply(post('two','ar',500,'c')),
      reply(post('three','it',999,'d')),reply(post('four','es')),reply(post('late','ar',1000,'e')),
      reply(post('foreign','es',500,'f'),'wrong'),reply(post('other','en',1,'g'))]}}
    return {feed:url.includes('arseblog.com')?[{post:root}]:[]}
  },start+1000,decode,(w,k,p)=>ingest(state,w.id,k,[p],w.match,start,start+1000))
  assert.deepEqual(s.ClubFeeds.byLanguage,{es:1,ar:1,it:1})
  assert.equal(s.MilanWorld.error,'HTTP 403')
  assert.equal(s.ArabicTags.received,1)
  assert.equal(state.items.length,4)
  assert.equal(state.reviewOnly,true)
})
