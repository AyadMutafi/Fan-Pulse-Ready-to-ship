import test from 'node:test'
import assert from 'node:assert/strict'
import {communities} from '../scripts/community-scan.mjs'
import {ingest,empty} from '../scripts/free-round.mjs'

const start=Date.parse('2026-12-26T15:00:00Z')
const w={id:1,codes:['ARS','CHE'],names:['Arsenal','Chelsea'],start,finish:start+10,match:t=>t.includes('Saka')?'p':null}
const when=n=>new Date(start+n).toISOString()
const post={id:3,name:'Arsenal vs Chelsea',published:when(-1)}
const comment={id:1,content:'Saka was amazing',published:when(10),post_id:3,creator_id:5,language_id:2}
const view=patch=>({post,creator:{id:5},community:{},comment:{...comment,...patch}})
const p={id:7,user_id:8,topic_id:83262,post_number:9,post_type:1,version:1,created_at:when(0),cooked:'Saka excelente'}
test('bounded community scan deduplicates, rejects quotes, edits and late replies',async()=>{
  const state=empty(2026,17)
  let queries=0
  const stats=await communities([w],start+20,async url=>{
    if(url.endsWith('/site'))return {all_languages:[{id:2,code:'fr'}]}
    if(url.includes('post/list'))return {posts:[]}
    if(url.includes('/search?')){
      queries++
      return {comments:[view({}),view({id:2,published:when(20)}),view({id:3,updated:when(12)}),
        view({id:4,content:'> Saka amazing'}),view({id:5,removed:true})]}
    }
    if(url.includes('search.json'))return {posts:[p,{...p,id:8}]}
    return {post_stream:{posts:[p,{...p,id:8,post_number:10,cooked:'<aside>Saka</aside>'}]}}
  },start+20,(game,k,row)=>ingest(state,game.id,k,[row],game.match,start,start+20))
  assert.equal(queries,8)
  assert.equal(stats.Lemmy.postMatch,1)
  assert.equal(stats.ForumSCP.received,1)
  assert.deepEqual(state.items.map(i=>i.language),['fr','unknown'])
  assert.equal(JSON.stringify(state).includes('Saka'),false)
})
test('blocked API stops immediately without suppressing independent forum',async()=>{
  const stats=await communities([w],start+20,async url=>{
    if(url.includes('lemmy.world'))throw Error('HTTP 429')
    return {posts:[]}
  },start+20,()=>assert.fail())
  assert.equal(stats.Lemmy.error,'HTTP 429')
  assert.equal(stats.ForumSCP.ok,1)
})
