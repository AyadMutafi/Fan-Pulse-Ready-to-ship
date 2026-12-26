import test from 'node:test'
import assert from 'node:assert/strict'
import {coverage,report} from '../scripts/player-coverage.mjs'
const squad=['Saka','Palmer'].map((name,i)=>({name,playerId:String(i),aliases:[name],clubCode:'AAA'}))
const post=(text,i=1)=>({text,time:i,author:String(i),url:'https://www.reddit.com/r/test/comments/abc/comment/c'+i+'/'})
const scan=posts=>coverage(squad,posts,1,100,'#AAABBB').find(p=>p.player==='Saka')
test('multilingual discovery preserves native scripts and ignores language filters',()=>{
  for(const text of ['سَـاكَا ممتاز','サカ最高','萨卡很棒','사카최고','Сака отлично','Saka genial','Saka शानदार','Saka رائع'])
    assert.equal(scan([post(text)]).mentions.length,1,text)
  assert.equal(scan([post('Osaka')]).mentions.length,0)
})
test('ambiguous names, duplicate authors, duplicates, missing sources and late posts excluded',()=>{
  assert.equal(scan([post('Saka Palmer'),post('Saka',100),{...post('Saka',3),url:''}]).mentions.length,0)
  assert.equal(scan([post('Saka great'),post('Saka great',2),{...post('Saka wow',3),author:'1'}]).mentions.length,1)
  assert(coverage([...squad,{...squad[0],playerId:'other'}],[post('ساكا')],1,100,'#AAABBB').every(r=>!r.mentions.length))
})
test('direct replies with no player name remain separate and retain both sources',()=>{
  const anchor={...post('Saka'),anchor:true}
  const r=scan([anchor,{...post('رائع',2),parent:anchor.url}])
  assert.equal(r.mentions.length,0)
  assert.equal(r.contextual[0].parent,anchor.url)
  assert.equal(r.action,'priority')
})
test('missing provider still reports every participant and excludes unused substitutes',async()=>{
  const game={id:12,event:3,started:true,team_h:1,team_a:2,kickoff_time:new Date(Date.now()-60000).toISOString()}
  const boot={teams:[{id:1,short_name:'ARS'},{id:2,short_name:'CHE'}],elements:[1,2,3].map(id=>({
    id,team:id===1?1:2,element_type:2,first_name:'Test',second_name:'Player'+id,web_name:'Player'+id}))}
  const stats=[1,2,3].map(id=>({id,explain:[{fixture:12,stats:[{identifier:'minutes',value:id===3?0:45}]}]}))
  const r=await report(3,[],async url=>url.includes('bootstrap')?boot:[game],async()=>stats,async()=>{throw Error()})
  assert.equal(r.fixtures[0].bluesky,'unavailable')
  assert.equal(r.fixtures[0].players.length,2)
  assert(r.fixtures[0].players.every(p=>!p.mentions.length))
})
