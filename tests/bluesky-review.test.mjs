import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {summarize} from '../scripts/bluesky-review.mjs'
import {aggregatePosts,postIdentity} from '../src/lib/fan-xi.ts'

function sample(same=false){
  const items=['a','b'].map((name,i)=>({
    url:'https://bsky.app/profile/did:plc:'+(same?'a':name).repeat(24)+'/post/3abcdefghijk'+i,
    fixture:161,platform:'Bluesky',author:same?'same-account':'author'+i,player:'private-player',
    time:1,hash:'hash'+i,contentHash:'exact'+i
  }))
  const state={week:17,season:2026,signature:'sig',reviewOnly:true,items,timing:{cutoff:2}}
  const fingerprint=createHash('sha256').update(JSON.stringify([4,17,items,'sig',2,{}])).digest('hex')
  const asOf=new Date(3).toISOString()
  const queue={asOf,fingerprint,leads:items.map(({url,fixture,player})=>({url,fixture,player,status:'positiveLead'}))}
  const summary={week:17,asOf,cutoff:2,reviewOnly:true,counts:{Bluesky:{positiveLead:2}}}
  return [state,queue,summary]
}

test('two-account sensitivity only, no identifiers or ranking credit',()=>{
  const args=sample()
  const result=summarize(17,...args)
  assert.deepEqual(result,{week:17,inventory:2,positive:2,negative:0,authors:2,players:1,playersWithTwoAuthors:1})
  assert.equal(summarize(17,...sample(true)).playersWithTwoAuthors,0)
  const posts=args[0].items.map(i=>({url:i.url,authorKey:i.author,stance:1,excerpt:'test'}))
  for(const p of posts)assert.equal(postIdentity(p.url),undefined)
  assert.equal(aggregatePosts(posts),null)
})

test('rejects stale, duplicate, incomplete and cross-week receipts',()=>{
  for(const edit of [
    s=>s.week=18,s=>s.items[0].time=3,(_,q)=>q.leads.pop(),
    (_,q)=>q.leads[1]=q.leads[0],(_,q)=>q.leads[0].player='other',
    (_,q)=>q.asOf=new Date(2).toISOString(),(_,q,r)=>r.counts.Bluesky.pending=1
  ]){
    const args=sample()
    edit(...args)
    assert.throws(()=>summarize(17,...args))
  }
})
