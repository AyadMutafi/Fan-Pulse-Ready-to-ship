import test from 'node:test'
import assert from 'node:assert/strict'
import {historicalElements,lineup,leads,matcher,discover,isAnchor} from '../scripts/history-discovery.mjs'
import {reviewedPosts} from '../scripts/recover-history.mjs'
import {dictionary} from '../scripts/player-coverage.mjs'
import audit from '../docs/research/history-audit.json' with {type:'json'}
import {decodeSnowflakeDate} from '../src/lib/validate-x-url.ts'

const teams=[{id:1,short_name:'ARS'},{id:2,short_name:'AVL'}]
const elements=[{id:12,first_name:'Bukayo',second_name:'Saka',web_name:'Saka',team:3,element_type:3}]
const fixture={event:2,id:20,team_h:2,team_a:1,kickoff_time:'2026-08-31T19:00:00Z',
  stats:[{identifier:'bps',h:[],a:[{element:12}]}]}
const active=[{id:12,explain:[{fixture:20,stats:[{identifier:'minutes',value:71}]}]}]
const roster=historicalElements([fixture],elements)
const squad=lineup(fixture,roster,teams,active)
const aliases=dictionary(elements)
const url='https://x.com/xrongest/status/2094520613117313535'
const time=decodeSnowflakeDate(url.split('/').pop()).getTime()
const sample={url,visibility:'public',created_at:new Date(time).toISOString(),content:'<p>Saka</p>',account:{bot:true}}
test('fixture side wins over mutable current club and minutes are fixture scoped',()=>{
  assert.equal(elements[0].team,3)
  assert.equal(squad[0].clubCode,'ARS')
  assert.throws(()=>lineup({...fixture,id:19},roster,teams,active))
  assert.throws(()=>historicalElements([{...fixture,stats:[{h:[{element:12}],a:[{element:12}]}]}],elements))
})
test('a link from a mirror stays a discovery hint, never a vote',()=>{
  const result=leads([sample],time,time+1)
  assert.deepEqual(result[0].links,[url])
  assert.ok(!('stance' in result[0]))
  for (const patch of [{edited_at:'2026-09-01'}, {visibility:'private'}, {reblog:{}}, {sensitive:true}])
    assert.deepEqual(leads([{...sample,...patch}],time,time+1),[])
  assert.deepEqual(leads([sample],time-1000,time),[])
  assert.deepEqual(leads([{...sample,created_at:new Date(time+2000).toISOString()}],time+1000,time+3000),[])
})
test('ambiguous names and multiple players are withheld',()=>{
  const names=matcher([...squad,{playerId:'b'}],{...aliases,b:['james','saka']})
  assert.equal(names('Saka'),undefined)
  assert.equal(matcher([...squad,{playerId:'b'}],{...aliases,b:['james']})('Saka and James'),undefined)
  assert.equal(matcher(squad,aliases)('ساكا'),'fpl-12')
})
test('reviewed links require supporter attribution, correct fixture, alias, time and original source',async()=>{
  const row={week:2,fixture:20,playerId:'fpl-12',role:'supporter',url,date:'2026-08-31',label:'positive',excerpt:'Saka'}
  const embed={url,provider_name:'X',author_url:'https://x.com/xrongest',html:'<p>Saka</p>'}
  const verify=(patch,source=embed,end=time+1)=>reviewedPosts([{...row,...patch}],fixture,squad,aliases,end,async()=>source)
  assert.equal((await verify({})).length,1)
  for(const patch of [{role:'journalist'},{week:1},{fixture:19},{playerId:'b'},{excerpt:'Other'},{label:'unknown'}])
    assert.deepEqual(await verify(patch),[])
  assert.deepEqual(await verify({},null),[])
  assert.deepEqual(await verify({},embed,time),[])
})
test('one standard week makes 31 bounded timeline reads, no paid access, no duplicate week result',async()=>{
  const teams=Object.keys({ARS:1,AVL:1,BOU:1,BRE:1,BHA:1,CHE:1,COV:1,CRY:1,EVE:1,FUL:1,HUL:1,IPS:1,LEE:1,LIV:1,MCI:1,MUN:1,NEW:1,NFO:1,TOT:1,SUN:1})
    .map((short_name,i)=>({name:'Team'+i,short_name,id:i+1}))
  const games=Object.entries(audit[0].finishes).map(([id,end],i)=>({
    id:+id,event:1,team_h:i*2+1,team_a:i*2+2,finished:true,
    kickoff_time:new Date(Date.parse(end)-7200000).toISOString()
  }))
  const elements=games.map((g,i)=>({id:i+1,team:g.team_h,first_name:'Player',second_name:'Example'+i,web_name:'Example'+i,element_type:1}))
  const rows=games.map((g,i)=>({id:i+1,explain:[{fixture:g.id,stats:[{identifier:'minutes',value:1}]}]}))
  let calls=0
  const r=await discover(async(key,url)=>{
    if(key==='b')return {teams,elements}
    if(key==='f')return games
    if(key==='l1')return {elements:rows}
    assert.equal(new URL(url).hostname,'mastodon.social')
    calls++
    return []
  },{X_BEARER_TOKEN:'disabled',REDDIT_APPROVED:'1'},[1])
  assert.equal(calls,31)
  assert.equal(r.played,10)
  assert.equal(r.redditEnabled,false)
  assert.deepEqual(r.candidates,[])
})
test('known club and reporter links cannot enter via a mistaken supporter label',async()=>{
  const club=url.replace('xrongest','ChelseaFC')
  assert.ok(isAnchor(club))
  assert.ok(isAnchor(url.replace('xrongest','HenryWinter')))
  const row={week:2,fixture:20,playerId:'fpl-12',role:'supporter',url:club,date:'2026-08-31',label:'positive',excerpt:'Saka'}
  assert.deepEqual(await reviewedPosts([row],fixture,squad,aliases,time+1,async()=>assert.fail('must not fetch')),[])
})
test('public discovery audit covers the season slice and contains counts only',async()=>{
  const {default:report}=await import('../docs/research/history-discovery.json',{with:{type:'json'}})
  assert.equal(report.reviewOnly,true)
  assert.equal(report.fixtures,150)
  assert.ok(report.registered>=report.played && report.played>0)
  assert.deepEqual(report.summary.map(row=>row.week),audit.map(row=>row.week))
  assert.deepEqual(Object.keys(report).sort(),['fixtures','played','redditEnabled','registered','reviewOnly','reviewQueue','summary'])
  for(const row of report.summary){
    assert.equal(row.queries,31)
    assert.equal(row.unavailable,0)
    assert.ok(Object.values(row).every(n=>Number.isInteger(n)&&n>=0))
    assert.ok(row.anchors<=row.originalLinks)
  }
  assert.equal(report.reviewQueue,report.summary.reduce((sum,r)=>sum+r.originalLinks-r.anchors,0))
})
test('respect feed reset and stop on repeated or undated rate limits',async()=>{
  const {timelineRead}=await import('../scripts/history-discovery.mjs')
  const waits=[]
  let calls=0
  const limited=async()=>{
    calls++
    return new Response(null,{status:429,headers:{'x-ratelimit-reset':'2026-12-28T03:45:00Z'}})
  }
  const result=await timelineRead('fixture',limited,n=>waits.push(n),()=>Date.parse('2026-12-28T03:43:00Z'))
  assert.equal(result.status,429)
  assert.equal(calls,2)
  assert.deepEqual(waits,[121500])
  assert.equal((await timelineRead('fixture',async()=>new Response(null,{status:429}),()=>assert.fail())).status,429)
})
