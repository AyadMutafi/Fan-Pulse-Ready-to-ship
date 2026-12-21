import assert from 'node:assert/strict'
import test from 'node:test'
import { EPL_CLUBS } from '../src/lib/epl-clubs.ts'
import { finished, parsePlayers, due, provider, syncRatings } from '../src/lib/epl-feed.ts'
import { liveWeeks, rankedXI } from '../src/lib/epl-live.ts'
import { seasonLeaders } from '../src/lib/epl-weekly-editions.ts'
import { completeFanXI } from '../src/lib/totw-view.ts'
const hour=3600000, now=Date.parse('2026-12-20T19:00Z')
const fixtures=Array.from({length:10},(_,i)=>({
  fixture:{id:i+1,status:{short:'FT'},timestamp:(now-3*hour)/1000},
  league:{id:39,season:2026,round:'Regular Season - 17'},
  teams:{home:EPL_CLUBS[2*i],away:EPL_CLUBS[2*i+1]},
}))
function lineup(i) {
  return Object.values(fixtures[i].teams).map((team,j)=>({
    team,players:[...'GDDDDMMMFFFFM'].map((position,k)=>{
      const id=100*i+20*j+k+1
      return {player:{id,name:'Example '+id},statistics:[{games:{
        minutes:k===12?null:k===11?12:90,position,rating:k===12?null:(5+(id%49)/10).toFixed(1),
      }}]}
    }),
  }))
}
const votes={myVotes:[],votes:EPL_CLUBS.map(c=>({teamCode:c.code,count:4,score:65}))}
const read=async path=>path.startsWith('fixtures?')?fixtures:lineup(Number(path.split('=')[1])-1)
const parsed=finished(fixtures,now)
test('no watchlist cap across 20 clubs, substitutes included, no duplicates on restart',async()=>{
  const saved=[]
  const run=()=>syncRatings(saved,read,async s=>{saved.push(s)},now)
  assert.equal((await run()).pending,5)
  assert.equal((await run()).pending,0)
  assert.equal((await run()).updated,0)
  const weeks=liveWeeks(saved,votes)
  const week=weeks.find(w=>w.matchweek===17)
  assert.equal(week.players.length,240)
  assert.equal(new Set(week.players.map(p=>p.clubCode)).size,20)
  assert(week.players.every(p=>p.playerId.startsWith('api-')))
  assert.equal(week.players.some(p=>p.playerId==='api-13'),false)
  assert(week.players.some(p=>p.playerId==='api-12'))
  for(const type of ['totw','flops']) assert(completeFanXI(rankedXI(week,type)))
  assert.equal(seasonLeaders([week])[0].player.matchRating,9800)
  assert.equal(liveWeeks(saved,undefined).find(w=>w.matchweek===17).players.length,0)
})
test('reject incomplete statistics, cross-league rows, postponed matches and premature FT',()=>{
  assert.equal(finished(fixtures,now-5*hour).length,0)
  assert.equal(finished([{...fixtures[0],league:{id:40,season:2026}}],now).length,0)
  assert.equal(finished([{...fixtures[0],fixture:{status:{short:'PST'}}}],now).length,0)
  assert.throws(()=>parsePlayers(parsed[0],lineup(0).slice(0,1),now))
  const rows=lineup(0)
  rows[0].players[0].statistics[0].games.rating=null
  const f=parsePlayers(parsed[0],rows,now)
  assert.equal(f.players[0].rating,null)
  assert.equal(due([parsed[0]],[f],now+hour).length,1)
})
test('late corrections replace fixture once and partial responses preserve good ratings',async()=>{
  const old=parsePlayers(parsed[0],lineup(0),now)
  const updated=[]
  const rows=lineup(0)
  const run=()=>syncRatings([old],async p=>p.startsWith('fixtures?')?[fixtures[0]]:rows,async f=>updated.push(f),now+4*hour)
  rows[0].players[0].statistics[0].games.rating=null
  assert.equal((await run()).failed,1)
  assert.equal(updated.length,0)
  rows[0].players[0].statistics[0].games.rating='9.7'
  assert.equal((await run()).updated,1)
  assert.equal(updated[0].players[0].rating,9700)
  assert.equal(due([parsed[0]],updated,now+5*hour).length,0)
})
test('provider rejects HTTP-200 errors, quota failures and partial pages',async()=>{
  for(const response of [Response.json({errors:{plan:'blocked'},response:[]}),new Response('',{status:429}),Response.json({paging:{total:2},response:[]})])
    await assert.rejects(provider('test',async()=>response)('fixtures'))
})
test('a reviewed match uses player sentiment over club mood with the new rating',()=>{
  const a=parsePlayers(parsed[0],lineup(0),now)
  a.week=2
  a.away='AVL'
  a.kickoff=Date.parse('2026-08-31T15:00Z')
  a.players[0].name='B. Saka'
  a.players[0].rating=8000
  const assessment=liveWeeks([a],votes).find(w=>w.matchweek===2).players.find(p=>p.playerId==='api-1')
  assert.equal(assessment.playerPosts,2)
  assert.equal(assessment.sentiment,10000)
  assert.equal(assessment.matchRating,8000)
  assert.equal(seasonLeaders([{matchweek:2,players:[assessment]}])[0].ratingScore,94)
})
test('late provider data cannot monopolise the backfill',async()=>{
  const retries=new Map(), saved=[]
  const run=()=>syncRatings(saved,async path=>path.startsWith('fixtures?')?fixtures: Number(path.split('=')[1])<=5?[]:read(path),
    async f=>{saved.push(f)},now,retries,async id=>{retries.set(id,now+hour)})
  assert.equal((await run()).failed,5)
  assert.equal((await run()).updated,5)
})
