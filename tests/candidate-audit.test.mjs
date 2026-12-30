import test from 'node:test'
import assert from 'node:assert/strict'
import {resolveBluesky,inspect,fingerprint,verifyCheckpoint} from '../scripts/candidate-audit.mjs'
import {currentAudit,dashboard,due} from '../scripts/free-monitor.mjs'
import {decode,empty,ingest} from '../scripts/free-round.mjs'
import {targetOpinion} from '../scripts/target-opinion.mjs'
import {postIdentity} from '../src/lib/fan-xi.ts'
const season=2026,week=17,cut=Date.parse('2026-12-28T20:52:38Z')
const w={id:1,start:cut-100000,aliases:{p:['saka','bukayo saka']},match:t=>/\bsaka\b/i.test(t)?'p':undefined}
const did='did:plc:'+'a'.repeat(24)
function post(i){
  return {uri:'at://'+did+'/app.bsky.feed.post/'+i,author:{did},indexedAt:new Date(cut-1).toISOString(),
    record:{$type:'app.bsky.feed.post',createdAt:new Date(w.start).toISOString(),text:'Saka was brilliant!'}}
}
const item=i=>({url:decode('Bluesky',post(i)).url,platform:'Bluesky',player:'p',language:'en'})
test('fixed-host reads batch by 25, ignore unsolicited records and isolate account labels',async()=>{
  const items=Array.from({length:26},(_,i)=>item(i))
  const calls=[]
  const batch=await resolveBluesky([...items,item(1),{...item(1),url:'https://example.org'}],async url=>{
    const u=new URL(url)
    assert.equal(u.origin,'https://public.api.bsky.app')
    const ids=u.searchParams.getAll('uris')
    calls.push(ids.length)
    return {posts:[post(99),...ids.reverse().map(uri=>{
      const p=post(uri.split('/').pop())
      if(p.uri===post(3).uri)p.author.labels=[{val:'bot'}]
      return p
    })]}
  })
  assert.deepEqual(calls,[25,1])
  assert.equal(batch.found.size,25)
  assert.ok(batch.excluded.has(items[3].url))
  assert.ok(!batch.found.has(item(99).url))
  const limit=await resolveBluesky(items,async()=>{throw Error('HTTP 429')})
  assert.equal(limit.requests,1)
  assert.equal(limit.failures,1)
  assert.equal(limit.found.size,0)
})
test('source identity, time, post, exact punctuation, player, cutoff and allowlist are independent',()=>{
  const s=empty(season,week),p=post(1)
  ingest(s,1,'Bluesky',[p],w.match,w.start,cut)
  const row={...decode('Bluesky',p),indexed:cut-1}
  const check=patch=>inspect(s.items[0],{...row,...patch},w,cut,season,week)
  assert.equal(check({}),'matched')
  assert.equal(check({author:'another'}),'identity changed')
  assert.equal(check({time:cut}),'outside window')
  assert.equal(check({time:w.start-1}),'outside window')
  assert.equal(check({indexed:cut}),'index time unconfirmed')
  assert.equal(check({text:'Saka was brilliant?'}),'content changed')
  assert.equal(check({url:item(2).url}),'unresolved')
  assert.equal(inspect({...s.items[0],player:'a'},row,w,cut,season,week),'target unclear')
  assert.equal(inspect({...s.items[0],contentHash:undefined},row,w,cut,season,week),'normalized only')
  assert.equal(postIdentity(row.url),undefined)
  assert.equal(JSON.stringify(s).includes('brilliant'),false)
})
test('private direct predicates in all eight languages and named sentences',async()=>{
  for(const [language,good,bad] of [
    ['en','Saka was class','Saka was a liability'],['fr','Saka était impérial','Saka était nul'],
    ['es','Saka fue un crack','Saka fue un desastre'],['pt','Saka foi um craque','Saka foi fraco'],
    ['it','Saka è stato il migliore','Saka è stato un disastro'],['ca','Saka era el millor','Saka era pèssim'],
    ['ro','Saka a fost genial','Saka a fost groaznic'],['ar','Saka كان خرافي','Saka كان سيئ']]){
    for(const [text,s] of [[good,'positive'],[bad,'negative']]){
      assert.equal((await targetOpinion(text,{...item(1),language},w)).suggestion,s,text)
    }
  }
  assert.equal((await targetOpinion('Another win. Saka was class! https://example.org',item(1),w)).suggestion,'positive')
  for(const t of ['Saka came off. Fantastic result!','Saka was brilliant?','Saka was class. Saka was awful.',
    'Saka was not brilliant','Saka was class 🙄','Saka’s teammate was brilliant','@Saka was excellent',
    'Saka was brilliant but offside','Substitution: Saka was brilliant','Saka 2 goals']){
    assert.equal((await targetOpinion(t,item(1),w)).suggestion,'review',t)
  }
})
test('recheck requires a closed round, no implicit promotion or stale results, bounded retries',async()=>{
  const s={...empty(season,week),players:[{id:'p',fixture:1}],pending:[],checked:cut,timing:{cutoff:cut},items:[item(1)]}
  await assert.rejects(verifyCheckpoint(s,{},[],{now:cut-1}),/Closed round/)
  assert.ok(due(s,cut,null))
  s.audit={reviewOnly:true,version:1,fingerprint:fingerprint(s),checked:cut,rows:[{status:'matched'}],
    sources:{},participants:1,links:1,matched:1,normalizedOnly:0,suggestedPlayers:1,matchedPlayers:1,target:1,
    excludedAccounts:0,allowlistedPlayers:0,failures:0,replayFailures:0,attempts:1}
  assert.ok(currentAudit(s))
  assert.ok(!due(s,cut+1,null))
  assert.ok(due(s,cut+1,'model'))
  const report=dashboard([s],[],cut+1,true)
  assert.ok(!report.includes(did))
  assert.ok(report.includes('allowlist: 0'))
  s.audit.failures=1
  assert.ok(!due(s,cut+1000,null))
  assert.ok(due(s,cut+3600000,null))
  s.audit.attempts=3
  assert.ok(!due(s,cut+3600000,null))
  s.items[0].player='other'
  assert.ok(!currentAudit(s))
})

import {supporterReplies} from '../scripts/epl-feeds.mjs'
test('explicit replay uses only the original club context and excludes off-topic posts and reposts',async()=>{
  const state={players:[{id:'p',club:'ARS'}],items:[{...item(1),fixture:1}]}
  const work=[{...w,codes:['ARS'],clubTags:['afc']}]
  const make=(id,text)=>{const p=post(id);p.record.text=text;return {post:p}}
  const seen=[]
  const stat=await supporterReplies(work,state,cut,async u=>{
    assert.equal(new URL(u).searchParams.get('actor'),did)
    return {feed:[make(1,'Saka goal'),make(2,'Great goal by Saka'),make(3,'Other subject'),make(4,'Saka today'),
      {...make(5,'Saka goal'),reason:{}},make(6,'Substitution: Saka')]}
  },decode,(_,rows)=>seen.push(...rows))
  assert.equal(stat.received,1)
  assert.equal(seen[0].uri,post(2).uri)
  const limited=await supporterReplies(work,state,cut,async()=>{throw Error('HTTP 429')},decode,()=>assert.fail())
  assert.equal(limited.error,'HTTP 429')
})
test('attribution stays with the named player and hearsay is held',async()=>{
  for(const [t,expected] of [
    ['What a goal by Saka!','positive'],['Saka missed a sitter.','negative'],
    ['Terrible pass from Saka','negative'],['Saka was off the pace','negative'],
    ['Saka bossed the midfield','positive'],['Saka said "what a goal"','review'],
    ['Saka was not at fault','review'],['Saka was benched. Incredible pass!','review'],
    ['FPL: Saka was brilliant','review'],['Saka was class. Saka missed a sitter.','review']
  ])assert.equal((await targetOpinion(t,item(1),w)).suggestion,expected,t)
  const unknown={...item(1),language:'unknown'}
  assert.equal((await targetOpinion('Saka was class',unknown,w)).suggestion,'review')
  const model=async()=>[{label:'negative',score:.9},{label:'positive',score:.07},{label:'neutral',score:.03}]
  assert.equal((await targetOpinion('Saka was class',unknown,w,model)).suggestion,'review')
  assert.equal((await targetOpinion('Saka was terrible',unknown,w,model)).suggestion,'negative')
})

import {cycle} from '../scripts/free-round.mjs'
test('full replay independently verifies appearances, FT and a saved link without promoting a vote',async()=>{
  const start='2026-12-26T15:00:00Z',ft='2026-12-26T16:57:00Z'
  const teams=[{id:1,name:'Arsenal',short_name:'ARS'},{id:2,name:'Chelsea',short_name:'CHE'}]
  const boot={teams,elements:[{id:1,team:1,element_type:3,first_name:'Bukayo',second_name:'Saka',web_name:'Saka'}]}
  const game={event:week,id:1,team_h:1,team_a:2,team_h_score:1,team_a_score:0,kickoff_time:start,started:true,finished:true}
  const data={header:{id:'1',league:{slug:'eng.1'},competitions:[{date:start,status:{type:{name:'STATUS_FULL_TIME',completed:true}},
    competitors:teams.map((t,i)=>({homeAway:i?'away':'home',team:{displayName:t.name},score:i?'0':'1'}))}]},
    wallclockAvailable:true,keyEvents:[{period:{number:2},type:{type:'end-regular-time'},wallclock:ft}]}
  const p=post(3)
  p.record.createdAt=ft
  p.record.langs=['en']
  p.indexedAt=ft
  const calls=[]
  const load=async url=>{
    calls.push(new URL(url).hostname)
    if(url.includes('/live/'))return {elements:[{id:1,explain:[{fixture:1,stats:[{identifier:'minutes',value:90}]}]}]}
    if(url.includes('scoreboard'))return {events:[{id:'1'}]}
    if(url.includes('summary?'))return data
    if(url.includes('getPosts?'))return {posts:[p]}
    assert.fail('Unplanned network request')
  }
  const s=await cycle(boot,[game],empty(season,week),[],load,cut)
  ingest(s,1,'Bluesky',[p],()=> 'fpl-1',Date.parse(start),s.timing.cutoff)
  s.items.push({...s.items[0]})
  const snapshot=JSON.stringify(s)
  const a=await verifyCheckpoint(s,boot,[game],{load,now:cut})
  assert.deepEqual([a.links,a.matched,a.suggestedPlayers,a.allowlistedPlayers],[2,1,1,0])
  assert.equal(a.rows[1].status,'duplicate')
  assert.ok(a.reviewOnly&&!JSON.stringify(a).includes(did))
  assert.ok(!JSON.stringify(a).includes('brilliant'))
  assert.equal(JSON.stringify(s),snapshot)
  assert.equal(calls.filter(x=>x==='fantasy.premierleague.com').length,2)
  data.keyEvents[0].wallclock='2026-12-26T16:58:00Z'
  await assert.rejects(verifyCheckpoint(s,boot,[game],{load,now:cut}),/Round changed/)
})
test('football language distinguishes criticism, sympathy and sarcastic praise',async()=>{
  for(const [text,label] of [
    ['What an unbelievable save from Saka','positive'],['That assist by Saka was outstanding','positive'],
    ['Saka had a game to forget','negative'],['Take Saka off now','negative'],
    ['Poor Saka. Feel for him.','review'],['Fantastic header from Saka. In the wrong box.','review'],
    ['Saka was excellent according to his manager','review']
  ])assert.equal((await targetOpinion(text,item(1),w)).suggestion,label,text)
})
test('first-person opinions and personal superlatives still need the right subject',async()=>{
  for(const [text,label] of [
    ['I am impressed with Saka','positive'],['Saka was worth every penny','positive'],
    ['Saka’s worst game of the season','negative'],['Frustrated with Saka today','negative'],
    ['I am happy with the manager. Saka came on.','review'],['Saka missed the game. Best match ever!','review']
  ])assert.equal((await targetOpinion(text,item(1),w)).suggestion,label,text)
})
