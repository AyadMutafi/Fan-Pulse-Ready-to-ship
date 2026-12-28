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
// QA-only, aggregate status only. Unverified metadata is diagnostic and never authorizes access.
const {url,authToken}=voteConfig(process.env)
const quoted=/^["']|["']$/.test(authToken)
const prefixed=/^(Bearer\s|TURSO_AUTH_TOKEN=)/i.test(authToken)
let time='unknown'
try {
 const [,payload]=authToken.split('.')
 const {exp,nbf}=JSON.parse(Buffer.from(payload,'base64url').toString())
 time=typeof exp==='number' && exp<=Date.now()/1000?'expired':typeof nbf==='number'&&nbf>Date.now()/1000?'early':typeof exp==='number'?'within-window':'no-exp'
} catch {}
console.log('QA70 CONFIG',quoted?'quoted':prefixed?'prefix':/^[\w-]+\.[\w-]+\.[\w-]+$/.test(authToken)?'jwt':'other-format',time)
try {
 const resp=await fetch(new URL('/v2/pipeline',url),{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
  headers:{'Content-Type':'application/json',Authorization:'Bearer '+authToken},
  body:JSON.stringify({requests:[{type:'execute',stmt:{sql:'SELECT 1'}},{type:'close'}]})
 })
 const msg=resp.ok?'':await resp.text()
 const reason=[/expired/i,/invalid signature/i,/malformed/i,/not yet valid/i,/invalid token/i,/not authorized/i,/database not found/i,/invalid audience/i].findIndex(pattern=>pattern.test(msg))
 console.log('QA70 CONNECT',resp.status,['expired','signature','format','early','invalid','unauthorized','missing','audience'][reason]??'no-detail')
} catch {console.log('QA70 CONNECT unavailable')}
const db=new PrismaClient({adapter:new PrismaLibSQL(voteConfig(process.env),{timestampFormat:'unixepoch-ms'})})
stage='read'
const old=await db.playerBallot.findMany({where:{fixture:157,player:367},select:{mood:true,createdAt:true}})
stage='identity-check'
const labels=new URL(url).hostname.split('.')[0]
const [counts]=await db.$queryRawUnsafe(`SELECT 
EXISTS(SELECT 1 FROM PlayerBallot) AS players,
EXISTS(SELECT 1 FROM FanVote) AS clubs,
EXISTS(SELECT 1 FROM FanVote WHERE teamCode='ARS' AND score=75 AND createdAt BETWEEN 1797831500000 AND 1797832300000) AS arsenal,
EXISTS(SELECT 1 FROM FanVote WHERE length(teamCode)=3 AND teamCode NOT IN ('ARS','QZX') AND context LIKE 'CLUB:%') AS other,
EXISTS(SELECT 1 FROM PlayerBallot WHERE fixture=157 AND player=367 AND CAST(createdAt AS TEXT)='1797831830353') AS exactTime`)
console.log('QA70 ID',/(^|-)(qa|staging|stage|test|sandbox)(-|$)/.test(labels)?'qa-name':'unconfirmed', 'target',old.length>0,'balanced',old.some(p=>p.mood==='Balanced'),'flags',...['players','clubs','arsenal','other','exactTime'].map(k=>Number(counts[k])))
status='checked'
await db.$disconnect()
}catch(e){status='failed';console.log('QA70 FAIL',mode,stage,e.name,String(e.code||'').slice(0,12),String(e.message).match(/\b(?:401|403|404|500|502|503|400|429|UNAUTHORIZED|not found|expired|FORBIDDEN|invalid token|fetch failed|ENOTFOUND|no such table|SQLITE_ERROR|invalid signature|timeout|TLS|unavailable|invalid date|unauthenticated|malformed|unexpected|not authorized|unauthorized|DATABASE_NOT_FOUND)\b/gi)?.slice(0,6))}
