import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { EPL_TEAMS } from '../src/lib/epl-teams.ts'
import { watch, discover, publicMentions } from '../src/lib/match-watch.ts'
import { auditTiming } from '../src/lib/timing-audit.ts'
import { PrismaClient } from '@prisma/client'

test('all 380 home and away combinations produce scoped post and reply searches', () => {
  assert.equal(EPL_TEAMS.length,20)
  for (const h of EPL_TEAMS) for (const a of EPL_TEAMS) {
    if (h === a) continue
    const w = watch(h.code,a.code)
    assert.equal(w.tag,'#'+h.code+a.code)
    assert.equal(new Set(w.handles).size,4)
    for (const handle of w.handles) {
      assert.match(handle,/^[A-Za-z0-9_]{1,15}$/)
      assert(new URL(w.replies).searchParams.get('q').includes('to:'+handle))
    }
    assert(new URL(w.anchors).searchParams.get('q').includes(w.tag))
    assert(new URL(w.reddit).searchParams.get('q').includes(h.name))
  }
  assert.throws(()=>watch('ARS','ARS'))
  assert.throws(()=>watch('ARS','bad'))
})
const now = Date.now()
function sample(letter, text) {
  const did = 'did:plc:'+letter.repeat(24)
  return { uri:'at://'+did+'/app.bsky.feed.post/abc', author:{ did },
    record:{ $type:'app.bsky.feed.post', text, createdAt:new Date(now-1000).toISOString() } }
}
test('public posts and replies are separate from evidence, duplicates and invalid links rejected', () => {
  const a = sample('a','Brilliant #ARSMUN')
  const b = sample('b','Poor #arsmun')
  b.record.reply = {parent:{}}
  const late = sample('c','Today #ARSMUN')
  late.record.createdAt = new Date(now-90000000).toISOString()
  const result = discover([a,b,late,null,sample('d',a.record.text),sample('a','Again #ARSMUN'),
    sample('e','#ARSMUNfake'),{...a,uri:'https://example.org'}], '#ARSMUN',now)
  assert.deepEqual(result.map(r=>[r.reply,r.cue]),[[false,'Praise term'],[true,'Criticism term']])
  assert(result.every(r=>r.url.startsWith('https://bsky.app/profile/') && !('score' in r)))
})
test('watch requests only the public search endpoint and reports errors',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(new URL(url).host,'public.api.bsky.app')
    assert.equal(options.credentials,'omit')
    return Response.json({posts:[sample('b','Superb #ARSMUN')]})
  })
  assert.equal((await publicMentions('#ARSMUN',new AbortController().signal)).length,1)
  mock.mock.mockImplementation(async()=>new Response(null,{status:429}))
  await assert.rejects(publicMentions('#ARSMUN',new AbortController().signal))
})
test('read-only Prisma check distinguishes missing table, partial timing and complete rounds',async()=>{
  const dir = mkdtempSync(join(tmpdir(),'watch-'))
  const db = new PrismaClient({datasources:{db:{url:'file:'+join(dir,'timing.db')}}})
  try {
    const games=Array.from({length:10},(_,id)=>({id,event:1,finished:true,kickoff_time:'2026-08-21T14:00:00Z'}))
    const schedule=async()=>games
    assert.equal((await auditTiming(db,schedule)).table,false)
    await db.$executeRaw`CREATE TABLE WeeklyTiming(season TEXT,week INTEGER,payload TEXT)`
    const finishes=Object.fromEntries(games.map(g=>[g.id,'2026-08-21T15:55:00Z']))
    const payload=JSON.stringify({week:1,finishes})
    await db.$executeRaw`INSERT INTO WeeklyTiming VALUES ('2026-27',1,${payload}),('2026-27',2,'{}'),('2026-27',16,'{}'),('2025-26',3,'{}')`
    assert.deepEqual(await auditTiming(db,schedule),{table:true,stored:[1,2],complete:[1]})
    assert.equal((await auditTiming(db,async()=>null)).complete,null)
  } finally {
    await db.$disconnect()
    rmSync(dir,{recursive:true,force:true})
  }
})
