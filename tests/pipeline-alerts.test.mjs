import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { notify } from '../scripts/pipeline-alerts.mjs'

const reason = 'unranked-over-48h'
function status(active) {
  return {weeks:Array.from({length:18},(_,i)=>({week:i+1,alert:active.includes(i+1)?reason:null})),
    alerts:active.map(week=>({week,reason}))}
}

function setup(t) {
  const dir=mkdtempSync(join(tmpdir(),'fp-alerts-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const fixture={dir,data:status([17]),posts:[],errors:[],code:200}
  fixture.run=(now=0,url='https://example.invalid/private-key')=>notify(dir,{
    url,now,log:m=>fixture.errors.push(m),
    request:async (target,options)=>{
      assert.equal(options.redirect,'error')
      if (!options.method) return Response.json(fixture.data)
      const payload=JSON.parse(options.body)
      assert.equal(options.headers['Idempotency-Key'],payload.id)
      fixture.posts.push(payload)
      return new Response(null,{status:fixture.code})
    }
  })
  return fixture
}

test('only new overdue weeks are sent across runs, including re-entry after resolution',async t=>{
  const f=setup(t)
  assert.equal(await f.run(),'sent')
  assert.equal(await f.run(4000000),'quiet')
  f.data=status([17,18,14])
  assert.equal(await f.run(),'sent')
  f.data=status([])
  assert.equal(await f.run(),'quiet')
  f.data=status([17])
  assert.equal(await f.run(),'sent')
  assert.deepEqual(f.posts.map(p=>p.weeks),[[17],[18,14],[17]])
  assert.notEqual(f.posts[0].id,f.posts[2].id)
})

test('failed delivery logs safely, retries after an hour and reuses its key',async t=>{
  const f=setup(t)
  f.code=503
  assert.equal(await f.run(),'failed')
  assert.equal(await f.run(900000),'backoff')
  f.code=200
  assert.equal(await f.run(3600000),'sent')
  assert.equal(f.posts[0].id,f.posts[1].id)
  assert.equal(await f.run(7200000),'quiet')
  assert.deepEqual(f.errors,['Pipeline alert delivery failed'])
  assert.doesNotMatch(readFileSync(join(f.dir,'last-alert-error.json'),'utf8'),/private-key/)
})

test('disabled, insecure and incomplete requests cannot clear existing alerts',async t=>{
  const f=setup(t)
  assert.equal(await f.run(0,''),'disabled')
  assert.equal(await f.run(0,'http://example.invalid'),'failed')
  assert.equal(await f.run(),'sent')
  f.data={weeks:[],alerts:[]}
  assert.equal(await f.run(),'failed')
  f.data={weeks:[{week:1,alert:null}],alerts:[]}
  assert.equal(await f.run(),'failed')
  f.data=status([17])
  assert.equal(await f.run(),'quiet')
  assert.equal(f.posts.length,1)
})
