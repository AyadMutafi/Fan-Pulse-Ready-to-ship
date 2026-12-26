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

import { classify } from '../scripts/local-sentiment.mjs'
import { dictionary, currentWeek } from '../scripts/player-coverage.mjs'
test('Romance languages, including regional codes and diacritics',()=>{
  for (const [lang,good,bad,mixed,uncertain] of [
    ['fr-FR','Saka a été exceptionnel','Saka est décevant','Saka était moyen','Saka n’est pas mauvais'],
    ['es-MX','Saka increíble','Saka pésimo','Saka regular','Saka no es malo'],
    ['pt-BR','Saka ótimo','Saka horrível','Saka mediano','Saka não foi péssimo'],
    ['it','Saka bravissimo','Saka deludente','Saka sufficiente','Saka non è scarso'],
    ['ro','Saka strălucit','Saka dezamăgitor','Saka acceptabil','Saka nu e slab'],
    ['ca','Saka excel·lent','Saka pèssim','Saka regular','Saka no és dolent'],
  ]) for(const [input,label] of [[good,'positive'],[bad,'negative'],[mixed,'mixed'],[uncertain,'review']])
    assert.equal(classify(input,[lang]),label,input)
  for(const s of ['Saka génial mais mauvais','Saka excellent ?','Saka #excellent','Saka incredible /s','Saka'])
    assert.equal(classify(s),'review')
  assert.equal(classify('Saka excellent',['ja']),'review')
})
test('all roster entries get accent-folded and compact aliases, even without minutes',()=>{
  const d=dictionary([{id:1,first_name:'Martín',second_name:'Ødegaard',web_name:'Ødegaard'},
    {id:2,first_name:'João',second_name:'Félix',web_name:'João Félix'}],{'fpl-2':['جواو فيليكس']})
  assert(d['fpl-1'].includes('odegaard'))
  assert(d['fpl-2'].includes('joaofelix'))
  assert(d['fpl-2'].includes('جواو فيليكس'))
})
test('current week detection and no-cost Reddit gating with independent provider failure',async()=>{
  const boot={events:[{id:2,is_current:true}],teams:[{id:1,short_name:'ARS',name:'Arsenal'},
    {id:2,short_name:'CHE',name:'Chelsea'}],elements:[{id:1,team:1,element_type:2,first_name:'Test',second_name:'Saka',web_name:'Saka'}]}
  assert.equal(await currentWeek(async()=>boot),2)
  await assert.rejects(currentWeek(async()=>({events:[]})))
  const game={id:1,event:2,team_h:1,team_a:2,started:true,kickoff_time:new Date(Date.now()-60000).toISOString()}
  const read=async url=>url.includes('bootstrap')?boot:[game]
  const stats=async()=>[{id:1,explain:[{fixture:1,stats:[{identifier:'minutes',value:1}]}]}]
  const env={REDDIT_APPROVED:'1',REDDIT_CLIENT_ID:'test',REDDIT_CLIENT_SECRET:'test',REDDIT_USER_AGENT:'test'}
  let calls=0
  const run=async()=>report(2,[],read,stats,async()=>{throw Error()}, {},env,async()=>{calls++;return {}},
    async()=>[post('Saka magnifique',Date.now()-5000)])
  assert.equal((await run()).fixtures[0].reddit,'disabled')
  assert.equal(calls,0)
  env.REDDIT_NO_COST='1'
  const f=(await run()).fixtures[0]
  assert.equal(calls,1)
  assert.equal(f.bluesky,'unavailable')
  assert.equal(f.players[0].mentions[0].sentiment,'positive')
})
