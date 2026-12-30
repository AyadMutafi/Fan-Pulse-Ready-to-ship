// Emit only aggregate telemetry for review. No URLs, identities or vote writes.
// Usage: node scripts/scan-receipts.mjs /private/2026-17.json [more checkpoints]
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

function finish(finishes) {
  const times = Object.values(finishes ?? {}).map(Date.parse)
  return times.length === 10 && times.every(Number.isFinite)
    ? new Date(Math.max(...times)).toISOString() : undefined
}

export function receipt(state, prior = {}) {
  if (state.season!==2026 || state.reviewOnly!==true || !Number.isInteger(state.week) ||
      state.week<1 || state.week>38 || !Array.isArray(state.items) ||
      !Number.isSafeInteger(state.checked) || state.checked <= 0 || state.checked>Date.now() ||
      Date.parse(prior.lastAttempt)>state.checked) throw Error('Invalid or stale checkpoint')
  const sample = state.sources?.Mastodon
  // Monitor stores the start of the last successful source read, even on partial runs.
  // Never replace a complete sample timestamp with a partial attempt.
  const success = sample?.ok>0 && !sample.failed && sample.lastSuccess>0 && sample.lastSuccess<=state.checked
  return {
    finishedAt:finish(state.timing?.finishes) ?? prior.finishedAt,
    lastAttempt:new Date(state.checked).toISOString(),
    lastSuccessfulScan:success ? new Date(sample.lastSuccess).toISOString() : prior.lastSuccessfulScan,
    candidates:state.items.length,
  }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const read = path=>JSON.parse(readFileSync(path,'utf8'))
  const file = new URL('../src/lib/scan-receipts.json',import.meta.url)
  const data = read(file)
  for (const {week,finishes} of read(new URL('../docs/research/history-audit.json',import.meta.url))) {
    data.weeks[week] ??= {finishedAt:finish(finishes),archived:true}
  }
  for (const path of process.argv.slice(2)) {
    const state = read(path)
    data.weeks[state.week] = receipt(state,data.weeks[state.week])
  }
  console.log(JSON.stringify(data,null,2))
}
