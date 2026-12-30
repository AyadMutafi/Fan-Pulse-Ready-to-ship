import test from 'node:test'
import assert from 'node:assert/strict'
import {globalPulse} from '../src/lib/global-pulse.ts'
import data from '../src/lib/competition-leaders.json' with {type:'json'}
import {parseLeaders} from '../scripts/global-shortlist.mjs'
import {cleanPicks,readPicks} from '../src/lib/award-picks.ts'
const players=data.competitions.flatMap(c=>c.players)
const reviews=players.slice(0,6).map(({id},i)=>({
  player:id,authorKey:'author'+i,stance:i===0?-1:1,createdAt:'2026-12-27T15:00:00Z',
  url:'https://www.reddit.com/r/soccer/comments/test/comment/test'+i+'/',excerpt:'Test opinion '+i
}))
const sample={...data,asOf:'2026-12-30'}
test('six competition shortlists, one entry per player and fan-only ordering',()=>{
  assert.equal(data.competitions.length,6)
  assert.ok(data.competitions.every(c=>c.players.length===5))
  const board=globalPulse(sample,reviews)
  assert.equal(board.candidates.length,new Set(players.map(p=>p.id)).size)
  assert.equal(board.leaders.length,5)
  assert.ok(!board.leaders.some(l=>l.id===players[0].id))
  assert.deepEqual(globalPulse({...sample,competitions:sample.competitions.toReversed()},reviews).leaders,board.leaders)
  assert.equal(globalPulse(sample,[...reviews,...reviews]).leaders[0].reactions,1)
  assert.throws(()=>parseLeaders('<html>challenge</html>'))
})
test('no rankings from discovery, insufficient players, missing quotes, duplicates or stale proof',()=>{
  const five=reviews.slice(0,5)
  for(const patch of [{url:'https://bsky.app/profile/user/post/abc'},{url:''},{url:reviews[1].url},
    {excerpt:''},{createdAt:'2026-12-30T00:00:00Z'},{createdAt:'2026-12-22T23:59:59Z'},{player:'missing'}]){
    assert.deepEqual(globalPulse(sample,[{...five[0],...patch},...five.slice(1)]).leaders,[])
  }
  assert.equal(globalPulse(data,[]).covered,0)
})
test('personal picks are separate, bounded, normalized and resilient to malformed data',()=>{
  assert.deepEqual(readPicks('{'),[[],[]])
  assert.deepEqual(readPicks('[[" Saka ","saka"],["محمد صلاح"]]'),[['Saka'],['محمد صلاح']])
  assert.deepEqual(cleanPicks(['Mbappé','Mbappe','<script>','Saka','Rodri','Kane','Messi','Ronaldo']),['Mbappé','Saka','Rodri','Kane','Messi'])
})
test('global search uses only approved free sessions and publishes nothing',async t=>{
  const {searchShortlist}=await import('../scripts/global-search.mjs')
  const denied=await searchShortlist({X_BEARER_TOKEN:'unused'},()=>assert.fail())
  assert.equal(denied.status,'approval unavailable')
  t.mock.method(globalThis,'fetch',async ()=>Response.json({access_token:'mock'}))
  const env={REDDIT_APPROVED:'1',REDDIT_NO_COST:'1',REDDIT_CLIENT_ID:'mock',REDDIT_CLIENT_SECRET:'mock',REDDIT_USER_AGENT:'test'}
  let count=0
  const created_utc=Date.parse(data.asOf)/1000-600
  const title=players[0].name+' was brilliant'
  const result=await searchShortlist(env,async url=>{
    assert.equal(new URL(url).hostname,'oauth.reddit.com')
    if(url.includes('/search?')){
      count++
      return Response.json({data:{children:count===1?[{data:{title,id:'abc',subreddit:'soccer',created_utc}}]:[]}})
    }
    const comment={subreddit:'soccer',link_id:'t3_abc',id:'test',created_utc,edited:false,author:'fan',body:title}
    return Response.json([{}, {data:{children:[comment,{...comment,edited:true}].map(data=>({kind:'t1',data}))}}])
  },async()=>{})
  assert.equal(count,denied.players)
  assert.equal(result.leads.length,1)
  assert.equal(globalPulse(data,result.leads).covered,0)
})
