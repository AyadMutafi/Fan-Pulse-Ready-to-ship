import test from 'node:test'
import assert from 'node:assert/strict'
import {decode,empty,ingest,cycle,coverage,timing} from '../scripts/free-round.mjs'
import {dashboard,weeksDue} from '../scripts/free-monitor.mjs'
import {postIdentity} from '../src/lib/fan-xi.ts'

const start=Date.parse('2026-08-21T19:00:00Z')
const post={visibility:'public',url:'https://mastodon.social/@fan/123',account:{acct:'fan'},
  created_at:new Date(start).toISOString(),content:'<p>Saka excellent</p>',language:'fr'}
const teams=[{name:'Arsenal',short_name:'ARS',id:1},{name:'Chelsea',short_name:'CHE',id:2}]
const player={id:1,team:1,element_type:3,first_name:'Bukayo',second_name:'Saka',web_name:'Saka'}
const game={started:true,id:10,team_h:1,team_a:2,event:1,kickoff_time:post.created_at}
const rows={elements:[{id:1,explain:[{fixture:10,stats:[{identifier:'minutes',value:1}]}]}]}
const boot={teams,elements:[player]}
test('private posts, boosts, edits, bots, sensitive and insecure links are discarded',()=>{
  for(const patch of [{visibility:'private'},{reblog:{}},{edited_at:'yesterday'},{account:{bot:true}},
    {sensitive:true},{url:'http://mastodon.social/@fan/123'}])
    assert.equal(decode('Mastodon',{...post,...patch}),undefined)
  assert.ok(!postIdentity(post.url))
})
test('Bluesky URI must agree with author and cannot become rating evidence',()=>{
  const did='did:plc:'+'a'.repeat(24)
  const p={uri:'at://'+did+'/app.bsky.feed.post/abc',author:{did},record:{text:'Test',createdAt:post.created_at}}
  assert.ok(!postIdentity(decode('Bluesky',p).url))
  assert.equal(decode('Bluesky',{...p,author:{did:'different'}}),undefined)
})
test('exclusive cutoff, repeat URL, text and author caps survive serialized retries',()=>{
  const s=empty(2026,1)
  const put=(state,patch)=>ingest(state,10,'Mastodon',[{...post,...patch}],()=> 'fpl-1',start,start+1)
  put(s,{created_at:new Date(start+1).toISOString()})
  assert.equal(s.items.length,0)
  put(s,{})
  const next=JSON.parse(JSON.stringify(s))
  put(next,{})
  put(next,{url:post.url+'2',content:'Saka magnifique'})
  put(next,{url:post.url+'3',account:{acct:'another'}})
  assert.equal(next.items.length,1)
  assert.equal(next.rejected.repeat,1)
  assert.equal(next.rejected.copyOrAuthor,2)
  assert.equal(next.items[0].language,'fr')
  assert.ok(!JSON.stringify(next).includes('excellent'))
})
test('source outage is distinct from zero, local runs never query commercial services',async()=>{
  const calls=[]
  const load=async u=>{
    calls.push(new URL(u).hostname)
    if(u.includes('bsky')) throw Error('HTTP 403')
    return u.includes('mastodon')?[post]:rows
  }
  const s=await cycle(boot,[game],empty(2026,1),['Bluesky','Mastodon'],load,start+1)
  assert.deepEqual([...new Set(calls)],['fantasy.premierleague.com','public.api.bsky.app','mastodon.social'])
  assert.equal(s.sources.Bluesky.error,'HTTP 403')
  assert.equal(s.sources.Bluesky.failed,1)
  assert.equal(s.sources.Mastodon.ok,25)
  assert.equal(coverage(s).links,1)
  assert.equal(s.timing,null)
  assert.equal(s.reviewOnly,true)
  assert.match(dashboard([s]),/unconfirmed/)
  assert.ok(!dashboard([s],['<script>']).includes('<script>'))
})
test('bench name collisions suppress ambiguous mentions',async()=>{
  const s=await cycle({...boot,elements:[player,{...player,id:2,first_name:'Other'}]},[game],
    empty(2026,1),['Mastodon'],async u=>u.includes('mastodon')?[post]:rows,start+1)
  assert.equal(s.players.length,1)
  assert.equal(s.items.length,0)
})
test('rolling window covers overlapping rounds and excludes future fixtures',()=>{
  assert.deepEqual(weeksDue([game,game,{...game,event:2},{...game,started:false,event:3}],start+1),[1,2])
  assert.deepEqual(weeksDue([game],start+3*86400000),[])
})
test('no approximate lock when time is missing',async()=>{
  assert.equal(await timing([{...game,finished:true}],teams,async()=>({events:[]}),start+1),null)
})
test('mirrors yield only separate lookup links, never player sentiment',()=>{
  const s=empty(2026,1)
  const date=Date.parse('2026-09-01T00:00:00Z')
  const content='Saka excellent https://x.com/xrongest/status/2094520613117313535'
  ingest(s,10,'Mastodon',[{...post,content,created_at:new Date(date).toISOString()}],()=> 'fpl-1',start,date+1)
  assert.equal(s.originals.length,1)
  assert.equal(s.items.length,0)
})
test('aggregate dashboard strips all comment links and hashes',async()=>{
  const s=await cycle(boot,[game],empty(2026,1),['Mastodon'],async u=>u.includes('mastodon')?[post]:rows,start+1)
  assert.ok(dashboard([s]).includes(post.url))
  const summary=dashboard([s],[],start+1,true)
  assert.ok(!summary.includes(post.url)&&!summary.includes(s.items[0].hash))
})

import {discussionPool,languages} from '../scripts/supporter-threads.mjs'
test('rank discussion starters, count multilingual replies once and respect precise boundaries',()=>{
  const pool=discussionPool(decode,start+100)
  const w={id:1,start,finish:start+10,tags:['ARSCHE'],clubTags:[],match:()=>null}
  const parents=[1,2,3,4].map(i=>({...post,id:String(i),content:'<p>#ARSCHE</p>',
    replies_count:i,account:{acct:'op',followers_count:i*100}}))
  pool.observe(w,parents,true)
  assert.deepEqual(pool.select().map(x=>x.p.id),['4','3','2'])
  const replies=languages.map((language,i)=>({...post,language,url:post.url+i,
    in_reply_to_id:'4',created_at:new Date(start+9+i).toISOString()}))
  const parent=pool.select()[0]
  const thread={descendants:[...replies,...replies,
    {...post,in_reply_to_id:'4',created_at:new Date(start+100).toISOString()},
    {...post,in_reply_to_id:'4',account:{acct:'op'}},{...post,in_reply_to_id:'1'}]}
  assert.equal(pool.accept(parent,thread).length,8)
  assert.equal(pool.stats.postMatch,7)
  assert.equal(pool.accept(parent,thread).length,0)
  for(const lang of languages)assert.equal(pool.stats.byLanguage[lang],1)
})
