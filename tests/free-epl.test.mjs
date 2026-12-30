import test from 'node:test'
import assert from 'node:assert/strict'
import {scanFeeds,multiMatcher,sampleCoverage,eventUpdate} from '../scripts/epl-feeds.mjs'
import {forumReply,replies} from '../scripts/epl-threads.mjs'
import {normalize} from '../scripts/player-coverage.mjs'
import {postIdentity} from '../src/lib/fan-xi.ts'
import {decode} from '../scripts/free-round.mjs'
import feeds from '../scripts/epl-feeds.json' with {type:'json'}
const start=Date.parse('2026-12-26T15:00Z')
const w={codes:['ARS'],id:1,start,match:t=>t==='Saka'?'a':undefined}
const did='did:plc:'+'a'.repeat(24)
const make=(n,time)=>({post:{uri:'at://'+did+'/app.bsky.feed.post/'+n,author:{did},record:{createdAt:new Date(time).toISOString(),text:'Saka'}}})
test('all 20 feed lists, bounded pagination, original-only, exclusive cutoff, cursor encoding',async()=>{
  assert.equal(Object.keys(feeds).length,20)
  for(const list of Object.values(feeds))assert.ok(list.every(uri=>uri.startsWith('at://did:plc:')))
  const calls=[],got=[]
  const load=async url=>{
    calls.push(url)
    return {cursor:'a&limit=900',feed:[make(1,start),make(2,start-1),make(3,start+1),{...make(4,start),reason:{}}]}
  }
  await scanFeeds([w],start+1,load,start+1,decode,(_,rows)=>got.push(...rows),true)
  assert.equal(calls.length,2)
  assert.equal(new URL(calls[1]).searchParams.get('cursor'),'a&limit=900')
  assert.equal(got.length,1)
  assert.ok(!postIdentity(decode('Bluesky',got[0]).url))
  const limited=await scanFeeds([w,w],start+1,async()=>{throw Error('HTTP 429')},start+1,decode,()=>assert.fail())
  assert.equal(limited.failed,1)
})
test('multi-player discussions and event notices never imply a sentiment suggestion',()=>{
  const match=multiMatcher([{playerId:'a'},{playerId:'b'}],{a:['jones','alice'],b:['jones','betty']},normalize)
  assert.deepEqual(match('Alice and Betty!'),['a','b'])
  assert.deepEqual(match('Alice and Jones'),[])
  assert.deepEqual(match('@Alice Betty'),[])
  assert.ok(eventUpdate('SUBSTITUTION: Alice for Betty'))
  assert.ok(eventUpdate('Bonus Pts'))
  const state={players:Array.from({length:306},(_,i)=>({id:i})),items:[{player:1,suggestion:'positive'},{player:1,suggestion:'review'}],pending:[],timing:{cutoff:start},discussions:[{ids:[1,2]}],events:[{ids:[3,4]}]}
  assert.deepEqual(sampleCoverage(state),{participants:306,target:245,single:1,matched:2,all:4,shortfall:243,suggested:1,completeRoster:true})
  assert.equal(sampleCoverage({...state,pending:[1]}).completeRoster,false)
})
test('fixed match forum URLs, no borrowed quotes, no edits',()=>{
  const html='data-content="post-22" itemid="https://glory-glory.co.uk/posts/22/" data-user-id="7" message-attribution-main <time data-timestamp="1798393187"><div class="bbWrapper"><blockquote>Alice</blockquote>Betty!</div><div class="js-selectToQuoteEnd">'
  const [p]=replies('Glory',html)
  assert.equal(p.text,'Betty!')
  assert.equal(forumReply('Glory',p),p)
  assert.equal(forumReply('Forest',p),undefined)
  assert.equal(postIdentity(p.url),undefined)
  assert.deepEqual(replies('Glory',html+'message-lastEdit'),[])
})

import {reviewLanguage,localSuggestion} from '../scripts/epl-feeds.mjs'
import {reviewPost} from '../scripts/football-ml/match-review.mjs'
test('missing language requires independent agreement and one unambiguous language cue',async()=>{
  const yes=async()=>[{label:'positive',score:0.95},{label:'neutral',score:0.04},{label:'negative',score:0.01}]
  for(const [text,hint] of [['What a save','en'],['Quelle passe','fr'],['jugó hoy','es'],['Jogou hoje','pt'],['giocato oggi','it'],['quin partit','ca'],['a fost','ro'],['لعب اليوم','ar']])
    assert.equal(reviewLanguage(text),hint)
  const check=t=>localSuggestion(t,'unknown',yes,reviewPost)
  assert.equal((await check('Alice was brilliant')).suggestion,'positive')
  for(const text of ['Alice brilliant','Alice was terrible','Alice was excellent hoy','Alice was not brilliant','@today Alice outstanding'])
    assert.equal((await check(text)).suggestion,'review')
})
