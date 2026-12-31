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
