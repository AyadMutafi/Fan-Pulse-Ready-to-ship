import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { test } from 'node:test'

const source = readFileSync(new URL('../scripts/fanpulse-email.gs',import.meta.url),'utf8')
const reason = 'unranked-over-48h'
function fixture() {
  const properties = new Map(), jobs = new Set()
  const f = {jobs, mail:[], errors:[], active:[17], count:18, status:200, quota:1}
  const runtime = {
    console:{log(){},error:message=>f.errors.push(message)},
    LockService:{getScriptLock:()=>({
      waitLock(){}, tryLock:()=>!f.busy, releaseLock(){}
    })},
    ScriptApp:{
      getProjectTriggers:()=>[...jobs],
      newTrigger:name=>({timeBased:()=>({everyHours:hours=>({create(){
        assert.equal(hours,1)
        jobs.add({getHandlerFunction:()=>name})
      }})})}),
      deleteTrigger:trigger=>jobs.delete(trigger)
    },
    PropertiesService:{getScriptProperties:()=>({
      getProperty:k=>properties.get(k),setProperty:(k,v)=>properties.set(k,v)
    })},
    MailApp:{
      getRemainingDailyQuota:()=>f.quota,
      sendEmail:message=>{if(f.fail) throw Error('secret');f.mail.push(message)}
    },
    UrlFetchApp:{fetch:(url,options)=>{
      assert.equal(url,'https://fan-pulse-ready-to-ship.onrender.com/api/pipeline-status')
      assert.equal(options.followRedirects,false)
      return {
        getResponseCode:()=>f.status,
        getContentText:()=>JSON.stringify({
          season:f.season,
          weeks:Array.from({length:f.count},(_,i)=>({week:i+1,alert:f.active.includes(i+1)?reason:null})),
          alerts:f.mismatch?[]:f.active.map(week=>({week,reason}))
        })
      }
    }}
  }
  runInNewContext(source,runtime)
  return Object.assign(f,{install:runtime.installFanPulseAlerts,check:runtime.checkFanPulse,stop:runtime.stopFanPulseAlerts})
}

test('installation schedules one hourly check and batches only real transitions',()=>{
  const f=fixture()
  f.active=[15,17]
  f.install(); f.install(); f.check()
  assert.equal(f.jobs.size,1)
  assert.equal(f.mail.length,1)
  assert.equal(f.mail[0].to,'fanpluse.founder@gmail.com')
  assert.match(f.mail[0].subject,/MW17, MW15/)
  f.active=[15,18]; f.check()
  assert.match(f.mail[1].subject,/MW18$/)
  f.active=[15,17,18]; f.check()
  assert.match(f.mail[2].subject,/MW17$/)
  f.season='2027-28'; f.check()
  assert.match(f.mail[3].subject,/2027-28/)
  f.stop()
  assert.equal(f.jobs.size,0)
})

test('short, inconsistent and unavailable snapshots cannot re-arm a delivered week',()=>{
  const f=fixture()
  f.check()
  f.active=[]; f.count=16; f.check()
  f.count=18; f.status=503; f.check()
  f.status=200; f.active=[17]; f.mismatch=true; f.check()
  f.mismatch=false; f.check()
  assert.equal(f.mail.length,1)
  assert.equal(f.errors.length,3)
})

test('no delivery while locked, out of quota or failing, then one successful retry',()=>{
  const f=fixture()
  f.busy=true; f.check()
  f.busy=false; f.quota=0; f.check()
  f.quota=1; f.fail=true; f.check()
  assert.equal(f.mail.length,0)
  assert.equal(f.errors.length,2)
  assert.doesNotMatch(f.errors.join(' '),/secret/)
  f.fail=false; f.check(); f.check()
  assert.equal(f.mail.length,1)
})

test('Hermes installer creates one finite script-only 14 minute job',async t=>{
  const {mkdtempSync,mkdirSync,writeFileSync,rmSync} = await import('node:fs')
  const {tmpdir} = await import('node:os')
  const {join,delimiter} = await import('node:path')
  const {execFileSync} = await import('node:child_process')
  if(process.platform==='win32')return t.skip('POSIX fake CLI')
  const home=mkdtempSync(join(tmpdir(),'fp-cron-'))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  mkdirSync(join(home,'scripts'))
  writeFileSync(join(home,'scripts','fanpulse.json'),'{}')
  writeFileSync(join(home,'hermes'), `#!/bin/sh
case "$2" in
  list) if test -f "$HERMES_HOME/job"; then cat "$HERMES_HOME/job"; fi ;;
  create) printf '%s\\n' "$@" > "$HERMES_HOME/job" ;;
  *) exit 1;;
esac
`,{mode:0o700})
  const run=now=>execFileSync(process.execPath,['--input-type=module','-e',
    "Date.now=()=>Date.parse('"+now+"');await import('./scripts/install-launch.mjs')"],
    {env:{...process.env,HERMES_HOME:home,PATH:home+delimiter+process.env.PATH},stdio:'pipe'})
  run('2027-01-01T12:00:00Z')
  assert.deepEqual(readFileSync(join(home,'job'),'utf8').trim().split('\n'),
    ['cron','create','every 14m','--no-agent','--script','fanpulse-health.py','--deliver','local',
     '--name','fanpulse-launch-health','--catch-up','off','--jitter-seconds','0','--repeat','720'])
  assert.throws(()=>run('2027-01-01T12:01:00Z'),/already exists/)
  assert.throws(()=>run('2027-01-09T00:00:00Z'),/expired/)
})
