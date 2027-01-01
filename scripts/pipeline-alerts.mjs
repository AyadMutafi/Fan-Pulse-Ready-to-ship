// One writer under the Hermes scan.lock. Never publish private scan data.
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

const statusUrl = 'https://fan-pulse-ready-to-ship.onrender.com/api/pipeline-status'
const reason = 'unranked-over-48h'
const season = JSON.parse(readFileSync(new URL('../src/lib/scan-receipts.json',import.meta.url))).season
const valid = week => Number.isInteger(week) && week >= 1 && week <= 38

function activeWeeks({weeks, alerts}) {
  if (!Array.isArray(weeks) || !weeks.length || !Array.isArray(alerts)) throw Error()
  const ids = new Set()
  for (const row of weeks) {
    if (!valid(row.week) || ids.has(row.week) ||
        ![null,reason,'missing-finish-time'].includes(row.alert)) throw Error()
    ids.add(row.week)
  }
  if (Math.max(...ids) !== ids.size) throw Error()
  const active = weeks.filter(w=>w.alert===reason).map(w=>w.week).sort((a,b)=>b-a)
  const flagged = alerts.filter(a=>a.reason===reason).map(a=>a.week).sort((a,b)=>b-a)
  if (JSON.stringify(active)!==JSON.stringify(flagged)) throw Error()
  return active
}

export async function notify(dir, {url=process.env.FP_ALERT_WEBHOOK_URL, request=fetch,
                                  now=Date.now(), log=console.error}={}) {
  if (!url) return 'disabled'
  const file = join(dir,'pipeline-alerts-'+season+'.json')
  function save(state) {
    const tmp = file+'.tmp'
    writeFileSync(tmp,JSON.stringify(state),{mode:0o600})
    renameSync(tmp,file)
  }
  let stage = 'configuration'
  try {
    const hook = new URL(url)
    if (hook.protocol!=='https:' || hook.username || hook.password) throw Error()
    stage = 'checkpoint'
    mkdirSync(dir,{recursive:true,mode:0o700})
    let previous = {delivered:[]}
    try { previous = JSON.parse(readFileSync(file,'utf8')) }
    catch (err) { if(err.code!=='ENOENT') throw err }
    if (!Array.isArray(previous.delivered) || !previous.delivered.every(valid)) throw Error()
    stage = 'status'
    const response = await request(statusUrl,{signal:AbortSignal.timeout(20000),redirect:'error'})
    if (!response.ok) throw Error()
    const snapshot = await response.json()
    const active = activeWeeks(snapshot)
    // An abbreviated history is not evidence of recovery.
    if (previous.delivered.some(w=>w>snapshot.weeks.length)) throw Error()
    const delivered = previous.delivered.filter(w=>active.includes(w))
    const weeks = active.filter(w=>!delivered.includes(w))
    stage = 'checkpoint'
    if (!weeks.length) {
      save({delivered})
      return 'quiet'
    }
    const same = JSON.stringify(previous.pending?.weeks)===JSON.stringify(weeks)
    if (same && previous.pending.retryAfter>now) return 'backoff'
    const id = same ? previous.pending.id : randomUUID()
    // Persist the retry key before the POST so an interrupted send is replayable.
    save({delivered,pending:{weeks,id,retryAfter:now+3600000}})
    stage = 'delivery'
    const sent = await request(hook,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json','Idempotency-Key':id},
      body:JSON.stringify({id,season,reason,weeks,statusUrl,
        text:'FanPulse · Unranked over 48 hours · '+weeks.map(w=>'MW'+w).join(', ')})
    })
    if (!sent.ok) throw Error()
    stage = 'checkpoint'
    save({delivered:active})
    return 'sent'
  } catch {
    // Hermes captures stderr. Also retain one private diagnostic without the URL.
    const message = 'Pipeline alert '+stage+' failed'
    log(message)
    try { writeFileSync(join(dir,'last-alert-error.json'),
      JSON.stringify({at:new Date(now).toISOString(),message}),{mode:0o600}) } catch {}
    return 'failed'
  }
}
