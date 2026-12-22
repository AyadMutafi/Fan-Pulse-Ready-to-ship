import { deadline } from '../src/lib/day-one.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ts from 'typescript'
import { PrismaClient } from '@prisma/client'
import * as next from 'next/server.js'
import * as crypto from 'node:crypto'
import * as ballot from '../src/lib/player-ballot.ts'
import * as result from '../src/lib/fixture-result.ts'
import * as rate from '../src/lib/rate-limit.ts'

const appearance = (id, fixture, value) => ({id,explain:[{fixture,stats:[{identifier:'minutes',value}]}]})
test('appearance is for this fixture, including double gameweeks', () => {
  const rows = [appearance(1,8,90),appearance(2,7,0),appearance(3,7,19),appearance(4,7,'90')]
  assert.deepEqual([...ballot.appearanceMinutes(rows,7)],[[3,19]])
})

test('real SQLite ballots persist edits, reject unconfirmed players and protect public summaries',async t => {
  const dir = mkdtempSync(join(tmpdir(),'fp-votes-'))
  const db = new PrismaClient({datasources:{db:{url:'file:'+join(dir,'votes.db')}}})
  t.after(async()=>{await db.$disconnect();rmSync(dir,{recursive:true,force:true})})
  const now = Date.UTC(2026,11,20)
  t.mock.method(Date,'now',()=>now)
  const match = { id:7,finished:false,finished_provisional:true,team_h_score:2,team_a_score:1,event:16,kickoff_time:new Date(now-86400000).toISOString(),team_h:1,team_a:2 }
  const imports = {
    '@/lib/day-one':{deadline}, '@/lib/week-lock':{readLock:async()=>null,rounds:()=>[{week:16,finishes:{7:new Date(Date.parse(match.kickoff_time)+7200000).toISOString()}}]},
    '@/lib/fixture-result':result, 'next/server':next, 'node:crypto':crypto, '@/lib/db':{db}, '@/lib/vote-store':{voteDb:()=>db}, '@/lib/player-ballot':ballot, '@/lib/rate-limit':rate,
    '@/lib/fpl-api':{
      fetchFixtures:async()=>[match],
      resolveTeamCodes:()=>new Map([[1,{code:'ARS'}],[2,{code:'AVL'}]]),
      fetchBootstrap:async()=>({teams:[],elements:[1,2,3].map(id=>({id,team:id===2?2:1,first_name:'QA',second_name:String(id)}))}),
    },
  }
  const source = readFileSync(new URL('../src/app/api/player-votes/route.ts',import.meta.url),'utf8')
  const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText
  const route={}
  const live=async()=>Response.json({elements:[appearance(1,7,90),appearance(2,7,4),appearance(3,7,0)]})
  new Function('exports','require','fetch',js)(route,name=>imports[name],live)
  const url='https://localhost/api/player-votes?fixture=7'
  const get=(cookie='',suffix='')=>route.GET(new next.NextRequest(url+suffix,{headers:{cookie}}))
  const write=(cookie,mood,player=1)=>route.POST(new next.NextRequest(url,{method:'POST',
    headers:{cookie,'x-fanpulse-ballot':'1','content-type':'application/json'},body:JSON.stringify({fixture:7,player,mood})}))
  const first=await get()
  assert.equal(first.status,200)
  const cookie=first.headers.get('set-cookie').split(';')[0]
  assert.equal((await first.json()).players.length,2)
  assert.equal((await write('', 'Pleased')).status,401)
  assert.equal((await write(cookie,'Thrilled',3)).status,422)
  assert.equal((await write(cookie,'Fantastic')).status,400)
  assert.equal((await write(cookie,'Frustrated')).status,200)
  assert.equal((await write(cookie,'Pleased')).status,200)
  await db.$disconnect()
  assert.equal(await db.playerBallot.count(),1)
  assert.equal((await (await get(cookie)).json()).players[0].mine,'Pleased')
  const summary=async()=> (await get('','&summary=1')).json()
  assert.equal((await summary()).players[0].distribution,null)
  assert.equal((await summary()).provisional,true)
  match.finished=true
  assert.equal((await summary()).provisional,true)
  assert.equal((await summary()).players[0].ballots,1)
  for(let i=0;i<19;i++){
    const other=await get()
    assert.equal((await other.json()).players[0].mine,null)
    assert.equal((await write(other.headers.get('set-cookie').split(';')[0],'Balanced')).status,200)
  }
  const report=await summary()
  assert.deepEqual(report.players[0].distribution,{Pleased:1,Balanced:19})
  assert.doesNotMatch(JSON.stringify(report),/voter|cookie|mine|session|score/i)
  match.finished=false
  match.team_h_score=null
  assert.equal((await get()).status,409)
  match.team_h_score=2
  match.finished_provisional=false
  assert.equal((await get()).status,409)
  assert.equal((await write(cookie,'Thrilled')).status,409)
  match.finished=true
  match.kickoff_time=new Date(now-ballot.windowMs).toISOString()
  assert.equal((await write(cookie,'Thrilled')).status,410)
})
