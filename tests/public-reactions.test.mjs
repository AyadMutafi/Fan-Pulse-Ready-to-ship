import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {assess,origin} from '../scripts/public-reactions.mjs'
import {normalize} from '../scripts/player-coverage.mjs'
import {postIdentity} from '../src/lib/fan-xi.ts'
import {dashboard} from '../scripts/free-monitor.mjs'

const digest = x=>createHash('sha256').update(x).digest('hex')
const author='did:plc:'+'a'.repeat(24)
const key='3abcdefghijk2'
const at='2026-12-30T19:01:00Z'
const time=Date.parse(at)
const text='Smith was excellent'
const fixture={id:177,start:time-1000,match:t=>/smith/i.test(t)?'fpl-1':undefined,aliases:{'fpl-1':['smith']}}
const item={url:'https://bsky.app/profile/'+author+'/post/'+key,platform:'Bluesky',time,fixture:177,
  player:'fpl-1',language:'en',author:digest('2026/18/Bluesky/'+author),hash:digest(normalize(text)),contentHash:digest(text)}
const raw={uri:'at://'+author+'/app.bsky.feed.post/'+key,cid:'fixture',indexedAt:at,author:{did:author},
  record:{$type:'app.bsky.feed.post',createdAt:at,text,langs:['en']}}
const check=(change={},input={},game=fixture,end=time+1)=>assess({...item,...input},{...raw,...change},game,end)

test('A direct opinion is a lead only. Identity, index and cutoff checks fail closed',async()=>{
  assert.equal(await check(),'positiveLead')
  assert.equal(postIdentity(item.url),undefined)
  for(const change of [{uri:raw.uri+'x'},{author:{did:author,labels:[{}]}},{cid:null},
    {indexedAt:new Date(time+1).toISOString()},{record:{...raw.record,text:text+'!'}},
    {record:{...raw.record,createdAt:'invalid'}},{embed:{record:{}}}])
    assert.notEqual(await check(change),'positiveLead')
  for(const change of [{author:'changed'},{hash:'changed'},{player:'fpl-2'},{contentHash:null}])
    assert.notEqual(await check({},change),'positiveLead')
  assert.equal(await check({}, {},fixture,time),'outside window')
  assert.equal(await check({}, {},{...fixture,match:()=>undefined}),'target unclear')
})

test('Mastodon origin must match the exact public, unedited status and account',async()=>{
  const url='https://mastodon.social/@fan/123'
  const mast={...item,url,platform:'Mastodon',author:digest('2026/18/Mastodon/fan@mastodon.social')}
  const post={id:'123',url,visibility:'public',created_at:at,account:{acct:'fan'},language:'en',content:'<p>'+text+'</p>'}
  assert.equal(await assess(mast,post,fixture,time+1),'positiveLead')
  assert.equal(postIdentity(url),undefined)
  for(const change of [{account:{acct:'fan',bot:true}},{edited_at:at},{visibility:'private'},
    {reblog:{}},{url:url+'1'},{sensitive:true},{account:{acct:'another'}},{id:'456'}])
    assert.notEqual(await assess(mast,{...post,...change},fixture,time+1),'positiveLead')
  for(const host of ['localhost','127.0.0.1','mastodon.social.example','mastodon.social@localhost'])
    assert.equal(origin({...mast,url:'https://'+host+'/@fan/123'}),undefined)
})

test('Private summary renders counts only, separate from stored evidence',()=>{
  const html=dashboard([],[],time,true,{week:18,reviewOnly:true,asOf:at,counts:{Bluesky:{needsReview:11}},items:[item]})
  assert.match(html,/Original post checks/)
  assert.match(html,/needsReview/)
  assert.ok(!html.includes(item.url))
})

test('Removing the private checkpoint expires derived records without network reads',async t=>{
  const {mkdtempSync,rmSync,writeFileSync,readdirSync}=await import('node:fs')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const {verify}=await import('../scripts/public-reactions.mjs')
  const dir=mkdtempSync(join(tmpdir(),'fp-origins-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  for(const file of ['checks','summary','review'])
    writeFileSync(join(dir,'mw18-origin-'+file+'.json'),'{}')
  await verify(dir,6,()=>assert.fail('network'))
  assert.deepEqual(readdirSync(dir),[])
})

test('MW17 binds author identity to its own round and never borrows MW18',async()=>{
  const earlier={...item,author:digest('2026/17/Bluesky/'+author)}
  assert.equal(await assess(earlier,raw,fixture,time+1,17),'positiveLead')
  assert.equal(await assess(earlier,raw,fixture,time+1,18),'identity changed')
  assert.equal(await assess(item,raw,fixture,time+1,17),'identity changed')
  await assert.rejects(assess(item,raw,fixture,time+1,19),/Unsupported/)
  const reports=[17,18].map(week=>({week,reviewOnly:true,asOf:at,counts:{Bluesky:{needsReview:1}}}))
  const html=dashboard([],[],time,true,reports)
  for(const week of [17,18])assert.ok(html.includes('MW'+week+' · Original post checks'))
})

test('weekly origin caches expire independently and a broken week does not block cleanup',async t=>{
  const {mkdtempSync,rmSync,writeFileSync,readdirSync}=await import('node:fs')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const {verifyBoth,verify}=await import('../scripts/public-reactions.mjs')
  const dir=mkdtempSync(join(tmpdir(),'fp-replay-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  for(const week of [17,18])writeFileSync(join(dir,'mw'+week+'-origin-summary.json'),'{}')
  writeFileSync(join(dir,'2026-18.json'),'{}')
  await assert.rejects(verify(dir,3,undefined,16),/Unsupported/)
  await assert.rejects(verifyBoth(dir),/MW 18/)
  assert.deepEqual(readdirSync(dir).sort(),['2026-18.json','mw18-origin-summary.json'])
})

test('named football expressions in eight languages require the exact participant',async()=>{
  const {targetOpinion}=await import('../scripts/target-opinion.mjs')
  const {matcher}=await import('../scripts/history-discovery.mjs')
  const aliases={a:['saka','ساكا'],b:['rice']}
  const match=matcher([{playerId:'a'},{playerId:'b'}],aliases)
  const check=async(text,language)=>(await targetOpinion(text,{language,player:'a'},{match,aliases})).suggestion
  for(const [lang,good,bad] of [
    ['en','Saka played a blinder','Saka had an absolute shocker'],
    ['es','¡Qué partidazo de Saka!','Saka jugó muy mal'],
    ['fr','Quel arrêt de Saka !','Quelle erreur de Saka'],
    ['pt','Golaço de Saka','Saka jogou muito mal'],
    ['it','Che parata di Saka','Saka ha giocato malissimo'],
    ['ca','Quina aturada de Saka','Quin error de Saka'],
    ['ro','Saka a jucat foarte bine','Ce greșeală de la Saka'],
    ['ar','هدف رائع من ساكا','ساكا قدم مباراة كارثية']
  ]){
    assert.equal(await check(good,lang),'positive',good)
    assert.equal(await check(bad,lang),'negative',bad)
    assert.equal(await check(good+'? ',lang),'review',good)
    assert.equal(await check(good+'. '+bad,lang),'review',lang)
  }
  for(const text of ['Saka no jugó muy bien','Qué partidazo de Saka y Rice','Qué partidazo de @Saka',
    'Qué partidazo de Saka 🙄','Qué partidazo de Saka 3-1','Saka jugó muy bien pero perdió'])
    assert.equal(await check(text,'es'),'review',text)
})

test('roster-specific spellings never resolve a bare shared name or a second participant',async()=>{
  const {dictionary}=await import('../scripts/player-coverage.mjs')
  const {matcher}=await import('../scripts/history-discovery.mjs')
  const people=[
    {id:1,first_name:'Bruno',second_name:'Borges Fernandes',web_name:'B.Fernandes'},
    {id:2,first_name:'Bruno',second_name:'Guimarães Rodriguez Moura',web_name:'Bruno G.'},
    {id:3,first_name:'Marcus',second_name:'Rashford',web_name:'Rashford'}
  ]
  const aliases=dictionary(people)
  const match=matcher(people.map(p=>({playerId:'fpl-'+p.id})),aliases)
  assert.equal(match('برونو فرنانديز ممتاز'),'fpl-1')
  assert.equal(match('Bruno Guimaraes jogou muito bem'),'fpl-2')
  assert.equal(match('رَاشْفُورْد لعب بشكل ممتاز'),'fpl-3')
  for(const text of ['Bruno','برونو','برونو فرنانديز راشفورد','Bruno Guimarães and Rashford'])
    assert.equal(match(text),undefined)
  assert.equal(matcher([{playerId:'fpl-1'},{playerId:'fpl-2'}],
    dictionary(people,{'fpl-2':['برونو فرنانديز']}))('برونو فرنانديز'),undefined)
})
