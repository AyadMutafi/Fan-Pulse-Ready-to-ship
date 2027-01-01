// Bound to the operator's private Apps Script project. No public web app,
// credentials, spreadsheet, Gmail read permission or external mail service.
const FP_URL = 'https://fan-pulse-ready-to-ship.onrender.com/api/pipeline-status'
const FP_TO = 'fanpluse.founder@gmail.com'
const FP_REASON = 'unranked-over-48h'

function installFanPulseAlerts() {
  const lock = LockService.getScriptLock()
  lock.waitLock(10000)
  try {
    const found = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'checkFanPulse')
    if (!found) ScriptApp.newTrigger('checkFanPulse').timeBased().everyHours(1).create()
  } finally {
    lock.releaseLock()
  }
  checkFanPulse()
}

function stopFanPulseAlerts() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'checkFanPulse')
    .forEach(t => ScriptApp.deleteTrigger(t))
}

function overdueWeeks_(snapshot) {
  const weeks = snapshot.weeks
  if (!Array.isArray(weeks) || !weeks.length || weeks.length > 38 ||
      !Array.isArray(snapshot.alerts)) throw Error('incomplete')
  const seen = new Set()
  const active = []
  for (const row of weeks) {
    if (!Number.isInteger(row.week) || row.week < 1 || row.week > weeks.length ||
        seen.has(row.week) || ![null, FP_REASON, 'missing-finish-time'].includes(row.alert))
      throw Error('invalid week')
    seen.add(row.week)
    if (row.alert === FP_REASON) active.push(row.week)
  }
  const listed = snapshot.alerts.filter(a=>a.reason === FP_REASON).map(a=>a.week)
  const descending = (a,b) => b-a
  if (JSON.stringify(listed.sort(descending)) !== JSON.stringify(active.sort(descending)))
    throw Error('inconsistent alerts')
  return active
}

function checkFanPulse() {
  const lock = LockService.getScriptLock()
  if (!lock.tryLock(1000)) return
  let step = 'pipeline response'
  try {
    const response = UrlFetchApp.fetch(FP_URL, {followRedirects:false, muteHttpExceptions:true})
    if (response.getResponseCode() !== 200) throw Error()
    const snapshot = JSON.parse(response.getContentText())
    const active = overdueWeeks_(snapshot)
    // Release #97 has no season field. Use the known season during rollout.
    const season = snapshot.season === undefined ? '2026-27' : snapshot.season
    if (typeof season !== 'string' || !/^20\d\d-\d\d$/.test(season)) throw Error()
    step = 'checkpoint'
    const store = PropertiesService.getScriptProperties()
    const key = 'fanpulse-overdue-' + season
    const previous = JSON.parse(store.getProperty(key) || '{"count":0,"sent":[]}')
    const count = snapshot.weeks.length
    if (!Number.isInteger(previous.count) || previous.count > count || !Array.isArray(previous.sent)
        || previous.sent.some(w=>!Number.isInteger(w) || w<1 || w>previous.count)) throw Error()
    const entered = active.filter(week=>!previous.sent.includes(week))
    // Persist recoveries even if delivery of a separate new alert fails.
    const retained = active.filter(week=>previous.sent.includes(week))
    store.setProperty(key,JSON.stringify({count,sent:retained}))
    if (!entered.length) return
    const labels = entered.map(w=>'MW'+w).join(', ')
    step = 'email delivery'
    if (MailApp.getRemainingDailyQuota() < 1) throw Error()
    MailApp.sendEmail({
      to:FP_TO,
      subject:'FanPulse '+season+' | Over 48 hours without a ranking | '+labels,
      body:labels+' finished more than 48 hours ago without a published ranking.\n\n'+
        'Review collection and verification before promotion. No ratings have been changed.\n'+FP_URL
    })
    step = 'delivery receipt'
    store.setProperty(key,JSON.stringify({count,sent:active}))
    console.log('FanPulse submitted '+entered.length+' overdue weeks for email delivery.')
  } catch (_) {
    console.error('FanPulse '+step+' failed. Check the next scheduled run.')
  } finally {
    lock.releaseLock()
  }
}
