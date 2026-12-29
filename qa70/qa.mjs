import {createServer} from 'node:http'
import {PrismaClient} from '@prisma/client'
import {PrismaLibSQL} from '@prisma/adapter-libsql/web'
import {voteConfig} from './src/lib/vote-config.ts'
import {install} from './scripts/reaction-db.mjs'
import * as matchday from './src/lib/matchday.ts'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const mode=readFileSync('mode','utf8').trim()
let stage='identity',status='starting'
createServer((req,res)=>{res.end(status)}).listen(Number(process.env.PORT||10000),'0.0.0.0')
try{
assert.equal(process.env.RENDER_SERVICE_ID,'srv-dckbmdrncjis73cgrph0')
const config=voteConfig(process.env)
assert.match(new URL(config.url).hostname,/^fanpulse-staging(?:-[a-z0-9-]+)?\.turso\.io$/)
const db=new PrismaClient({adapter:new PrismaLibSQL(config,{timestampFormat:'unixepoch-ms'})})
assert.ok(['write','read'].includes(mode))
stage='isolation'
const tables=await db.$queryRawUnsafe("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE 'libsql_%'")
if(mode==='write' && tables.length===0){
 await db.$transaction(async tx=>{
  for(const sql of readFileSync('prisma/votes.sql','utf8').split(';')) if(sql.trim()) await tx.$executeRawUnsafe(sql.trim())
  await tx.$executeRawUnsafe("CREATE TABLE FanPulseStagingOnly (marker TEXT PRIMARY KEY)")
  await tx.$executeRawUnsafe("INSERT INTO FanPulseStagingOnly VALUES ('fp-qa-20261229')")
 },{timeout:30000})
}
assert.deepEqual(await db.$queryRawUnsafe("SELECT marker FROM FanPulseStagingOnly"),[{marker:'fp-qa-20261229'}])
const sessionId='qa70-9c2d478b3e',teamCode='QZX'
const where={teamCode,sessionId}
const route={}
const deps={'@/lib/matchday':matchday,'@/lib/vote-store':{voteDb:()=>db},'@/lib/rate-limit':{getClientIp:()=> 'qa',rateLimit:()=>({ok:true})},'next/server':{NextResponse:Response}}
new Function('exports','require',ts.transpileModule(readFileSync('src/app/api/fan-vote/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(route,k=>deps[k])
if(mode==='write'){
stage='migration'
await install(db)
stage='insert'
if(await db.fanVote.count({where:{teamCode}})===0){
for(const [score,reason] of [[75,'Tactics'],[25,'Defence']]){
const result=await route.POST(new Request('http://localhost/',{method:'POST',body:JSON.stringify({...where,score,reason})}))
assert.equal(result.status,200)
const current=await db.fanVote.findMany({where})
assert.equal(current.length,1)
assert.equal(current[0].score,score)
assert.equal(current[0].context,'CLUB:'+reason)
console.log('QA70 saved',score,reason)
}
}
}
stage='check'
const rows=await db.fanVote.findMany({where})
assert.equal(rows.length,1)
const [r]=rows
assert.equal(r.score,25)
assert.equal(r.context,'CLUB:Defence')
const response=await route.GET(new Request('http://localhost/?session='+sessionId))
assert.deepEqual((await response.json()).myVotes,[{teamCode,score:25,reason:'Defence'}])
const counts=await db.$queryRawUnsafe("SELECT ballots,negative FROM ReactionDay WHERE club='QZX' ORDER BY day DESC LIMIT 1")
assert.equal(Number(counts[0].ballots),1)
assert.equal(Number(counts[0].negative),1)
const reasons=await db.$queryRawUnsafe("SELECT reason FROM ClubReactionReasons WHERE club='QZX'")
assert.deepEqual(reasons,[{reason:'Defence'}])
const tag=createHash('sha256').update(JSON.stringify([r.id,r.createdAt,r.updatedAt,r.score,r.context])).digest('hex')
status='pass'
console.log('QA70 PASS',mode,tag)
await db.$disconnect()
}catch(e){status='failed';console.log('QA70 FAIL',mode,stage,e.name,String(e.code||'').slice(0,12),String(e.message).match(/\b(?:401|403|404|500|502|503|400|429|UNAUTHORIZED|not found|expired|FORBIDDEN|invalid token|fetch failed|ENOTFOUND|no such table|SQLITE_ERROR|invalid signature|timeout|TLS|unavailable|invalid date|unauthenticated|malformed|unexpected|not authorized|unauthorized|DATABASE_NOT_FOUND)\b/gi)?.slice(0,6))}
