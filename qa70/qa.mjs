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
stage='read-only'
const rows=await db.$queryRawUnsafe(`SELECT id, score, context, CAST(createdAt AS TEXT) AS created, CAST(updatedAt AS TEXT) AS updated
FROM FanVote WHERE context LIKE 'CLUB:%' AND length(context)>5
ORDER BY createdAt,id LIMIT 100`)
const verified=rows.filter(row=>matchday.savedReason(row.context) && row.id && row.created && row.updated && Number.isInteger(row.score))
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
assert.ok(verified.length)
assert.equal(new Set(verified.map(v=>v.id)).size,verified.length)
console.log('QA70 SNAPSHOT',verified.length,digest(verified.map(v=>[v.id,v.score,v.context,v.created,v.updated])))
const [dup]=await db.$queryRawUnsafe(`SELECT EXISTS(SELECT 1 FROM FanVote WHERE context LIKE 'CLUB:%' GROUP BY teamCode,sessionId HAVING count(*)>1) AS repeated`)
console.log('QA70 DUPLICATES',Number(dup.repeated))
status='checked'
await db.$disconnect()
}catch(e){status='failed';console.log('QA70 FAIL',mode,stage,e.name,String(e.code||'').slice(0,12),String(e.message).match(/\b(?:401|403|404|500|502|503|400|429|UNAUTHORIZED|not found|expired|FORBIDDEN|invalid token|fetch failed|ENOTFOUND|no such table|SQLITE_ERROR|invalid signature|timeout|TLS|unavailable|invalid date|unauthenticated|malformed|unexpected|not authorized|unauthorized|DATABASE_NOT_FOUND)\b/gi)?.slice(0,6))}
