import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { PrismaLibSQL } from '@prisma/adapter-libsql'
import { voteConfig, transferKey } from '../src/lib/vote-config.ts'
import { initialize } from '../scripts/setup-votes.mjs'

test('production never silently switches to disposable SQLite', () => {
  assert.equal(voteConfig({NODE_ENV:'development'}),null)
  for (const env of [{RENDER:'true'}, {NODE_ENV:'production'}, {TURSO_AUTH_TOKEN:'test'},
    {TURSO_DATABASE_URL:'file:/data/votes.db',TURSO_AUTH_TOKEN:'test'}]) {
    assert.throws(()=>voteConfig(env))
  }
  assert.equal(voteConfig({TURSO_DATABASE_URL:'libsql://qa.turso.io',TURSO_AUTH_TOKEN:'test'}).url,'https://qa.turso.io')
})

test('import all vote types once, replace app storage, reconnect and edit',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'durable-'))
  const connect=()=>new PrismaClient({adapter:new PrismaLibSQL({url:'file:'+join(dir,'votes.db')},{timestampFormat:'unixepoch-ms'})})
  let db=connect()
  t.after(async()=>{await db.$disconnect();rmSync(dir,{recursive:true,force:true})})
  const date=new Date('2026-12-19T18:00:00Z')
  const times={createdAt:date,updatedAt:date}
  const saga={playerName:'Test',toClubCode:'ABC'}
  const fixture={season:'2026-27',fixture:7,player:8,voter:'anon'}
  const source={
    fanVote:{findMany:async()=>[{...times,id:'c',sessionId:'a',teamCode:'ABC',score:85}]},
    playerBallot:{findMany:async()=>[{...times,...fixture,week:16,club:'ABC',name:'Test',mood:'Pleased',kickoff:date}]},
    transferVote:{findMany:async()=>[{...times,id:'t',sagaId:'old',saga,sessionId:'a',vote:'good'}]},
  }
  assert.deepEqual(await initialize(db,source),[1,1,1])
  await db.$disconnect()
  db=connect()
  await assert.rejects(initialize(db,null))
  assert.equal((await db.fanVote.findFirst()).score,85)
  assert.equal((await db.playerBallot.findFirst()).kickoff.toISOString(),date.toISOString())
  assert.equal(await db.transferVote.count({where:{sagaId:transferKey({...saga,id:'new'})}}),1)
  const data={...fixture,week:16,club:'ABC',name:'Test',mood:'Thrilled',kickoff:date}
  await db.playerBallot.upsert({where:{season_fixture_player_voter:fixture},create:data,update:{mood:data.mood}})
  await db.$disconnect()
  db=connect()
  assert.equal(await db.playerBallot.count(),1)
  assert.equal((await db.playerBallot.findFirst()).mood,'Thrilled')
})
