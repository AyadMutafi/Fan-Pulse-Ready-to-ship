import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {PrismaClient} from '@prisma/client'
import {PrismaLibSQL} from '@prisma/adapter-libsql'
import {initialize} from '../scripts/setup-votes.mjs'
import {install} from '../scripts/reaction-db.mjs'
import {redditSession,redditEnabled} from '../src/lib/social-week.ts'
import {evidencedRating} from '../src/lib/fan-rating.ts'

test('Reddit requires approval and zero-cost confirmation before authentication',async()=>{
  const env={REDDIT_CLIENT_ID:'test',REDDIT_CLIENT_SECRET:'test',REDDIT_USER_AGENT:'test',REDDIT_APPROVED:'1',REDDIT_NO_COST:'1'}
  assert.ok(redditEnabled(env))
  for(const key of Object.keys(env)){
    const missing={...env,[key]:''}
    assert.equal(redditEnabled(missing),false)
    await assert.rejects(redditSession(missing),/Approved no-cost/)
  }
})

test('private aggregates track edits, restart, deletion and fixture boundaries',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'reactions-'))
  const connect=()=>new PrismaClient({adapter:new PrismaLibSQL({url:'file:'+join(dir,'db.sqlite')},{timestampFormat:'unixepoch-ms'})})
  let db=connect()
  t.after(async()=>{await db.$disconnect();rmSync(dir,{recursive:true,force:true})})
  await initialize(db)
  const vote={teamCode:'ARS',score:60,sessionId:'private',context:'CLUB:Tactics'}
  const {id}=await db.fanVote.create({data:vote})
  await install(db)
  await install(db)
  const today=()=>db.$queryRawUnsafe("SELECT * FROM ReactionDay WHERE day=date('now')")
  assert.equal(Number((await today())[0].positive),1)
  await db.$executeRawUnsafe("INSERT INTO ReactionDay VALUES ('2001-01-01','ARS',1,1,0,0)")
  await db.fanVote.update({where:{id},data:{score:49,context:'CLUB:Defence'}})
  await db.fanVote.create({data:{...vote,sessionId:'second',score:50,context:'GENERAL'}})
  await db.fanVote.create({data:{...vote,sessionId:'match',matchId:'1'}})
  const player={season:'2026-27',week:2,fixture:15,player:1,club:'ARS',name:'Test',mood:'Good',kickoff:new Date(),voter:'private'}
  await db.playerBallot.create({data:player})
  await db.playerBallot.updateMany({data:{mood:'Mixed'}})
  await db.playerBallot.create({data:{...player,fixture:16}})
  await db.$disconnect()
  db=connect()
  const [r]=await today()
  assert.deepEqual([r.ballots,r.positive,r.mixed,r.negative].map(Number),[2,0,1,1])
  const reasons=await db.$queryRawUnsafe('SELECT * FROM ClubReactionReasons')
  assert.deepEqual(reasons.map(r=>r.reason),['Defence'])
  const rows=await db.$queryRawUnsafe('SELECT * FROM PlayerReactionCounts')
  assert.equal(rows.length,2)
  for(const row of rows){
    assert.equal(Number(row.ballots),1)
    assert.equal(evidencedRating(90,row.evidenceUrl),null)
    assert.deepEqual(Object.keys(row).sort(),['ballots','club','fixture','mood','player','season','week'])
  }
  await db.fanVote.deleteMany()
  assert.deepEqual(await today(),[])
  assert.equal(Number((await db.$queryRawUnsafe('SELECT positive FROM ReactionDay'))[0].positive),1)
})
