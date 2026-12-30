import test from 'node:test'
import assert from 'node:assert/strict'
import {auditRound,mw17Threads} from '../scripts/free-evidence.mjs'
import {reddit} from '../src/lib/social-week.ts'
const start=Date.parse('2026-12-26T12:30:00Z')
const end=start+90000000
const game={team_h:1,team_a:2,id:161,event:17,started:true,finished:true,kickoff_time:new Date(start).toISOString()}
const boot={teams:[{id:1,short_name:'AVL'},{id:2,short_name:'LEE'}],elements:[{id:1,first_name:'Test',second_name:'Alpha',web_name:'Alpha',team:1,element_type:2}]}
const rows=[{id:1,explain:[{fixture:161,stats:[{identifier:'minutes',value:45}]}]}]
test('free X audit checks the linked original only, rejects press, never calls metered search',async()=>{
  const url='https://x.com/example/status/'+(BigInt(start+2000-1288834974657)<<22n)
  const state={week:17,reviewOnly:true,originals:[url,url,url.replace('example','LFC')].map(url=>({url,fixture:161}))}
  const result=await auditRound(state,boot,[game],rows,{cutoff:end},{X_BEARER_TOKEN:'unused'},async u=>{
    assert.equal(new URL(u).hostname,'publish.x.com')
    return {url,provider_name:'X',author_url:'https://x.com/example',html:'<p>Alpha was brilliant</p>'}
  },end)
  assert.equal(result.anchors,1)
  assert.equal(result.embeds,1)
  assert.equal(result.xReview,1)
  assert.equal(result.redditSuggestedPlayers,0)
  await assert.rejects(auditRound(state,boot,[game],rows,null))
  await assert.rejects(auditRound({...state,week:18},boot,[game],rows,{cutoff:end}))
})
test('pinned thread IDs require fresh subreddit, fixture and exact comment metadata',async t=>{
  const ids=mw17Threads[161]
  assert.equal(Object.keys(mw17Threads).length,10)
  const base={subreddit:'avfc',created_utc:start/1000+10,id:'a',link_id:'t3_'+ids[0],body:'Alpha was brilliant',author:'fan',edited:false}
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.includes('/api/info'))return Response.json({data:{children:ids.map((id,i)=>({data:{id,created_utc:start/1000,title:'Post Match Thread Aston Villa Leeds',subreddit:i?'elsewhere':'avfc'}}))}})
    assert.ok(url.includes('/r/avfc/comments/'+ids[0]))
    return Response.json([{}, {data:{children:[{},{edited:true},{subreddit:'other'},{link_id:'t3_wrong'},{created_utc:end/1000},{author:'[deleted]'}].map(p=>({kind:'t1',data:{...base,...p}}))}}])
  })
  const posts=await reddit({},['Aston Villa','Leeds'],start,end,ids)
  assert.equal(posts.length,1)
  assert.ok(posts[0].url.includes('/r/avfc/'))
})
