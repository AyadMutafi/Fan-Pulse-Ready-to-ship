// Node 24, no packages. One deliberate connection test, or a private Hermes batch.
import { readdirSync, readFileSync, existsSync, writeFileSync, renameSync, mkdirSync, rmdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { collect, schedule } from '../src/lib/player-collection.ts'

export async function probe(token, request = fetch) {
  if (!token?.trim()) throw Error('Missing X_BEARER_TOKEN')
  const params = new URLSearchParams({ query: '"Premier League" -is:retweet', max_results: '10', 'tweet.fields': 'author_id,created_at' })
  const response = await request('https://api.x.com/2/tweets/search/recent?' + params, {
    headers: { Authorization: 'Bearer ' + token.trim() }, signal: AbortSignal.timeout(15000), redirect:'error',
  })
  if (!response.ok) throw Error('X HTTP ' + response.status)
  const { meta, data = [], errors } = await response.json()
  if (!Array.isArray(data) || errors?.length || meta?.result_count !== data.length || data.length > 10 ||
      data.some(p => !p.id || !p.author_id || !Number.isFinite(Date.parse(p.created_at)) || !p.text)) throw Error('Incomplete response')
  return data.length
}

// Each reservation allows one request of up to 100 resources. Reserve before calling
// X so timeouts, failed requests and retries cannot exceed the directory budget.
export async function batch(dir, token, limit, request = fetch, now = Date.now()) {
  if (!token?.trim() || !Number.isSafeInteger(limit) || limit < 1) throw Error('Missing token or positive request cap')
  const lock = join(dir, '.running')
  mkdirSync(lock, { mode:0o700 })
  try {
    const ledger = join(dir, '.requests')
    let used = existsSync(ledger) ? Number(readFileSync(ledger, 'utf8')) : 0
    if (!Number.isSafeInteger(used) || used < 0) throw Error('Invalid request ledger')
    const save = (file, value) => {
      writeFileSync(file+'.tmp', JSON.stringify(value), {mode:0o600})
      renameSync(file+'.tmp', file)
    }
    const counted = async (url, options) => {
      if (used >= limit) throw Error('Request cap reached')
      save(ledger, ++used)
      return request(url, {...options, redirect:'error'})
    }
    let completed = 0, failed = 0
    for (const name of readdirSync(dir).filter(s => s.endsWith('.assignment')).sort()) {
      const file = join(dir, name)
      try {
        const a = JSON.parse(readFileSync(file,'utf8'))
        const path = file+'.slots'
        const slots = existsSync(path) ? JSON.parse(readFileSync(path,'utf8')) : []
        for (const w of schedule(a)) {
          if (slots.some(s => s.key===w.key && s.query===w.query && s.start===w.start && s.end===w.end)) continue
          if (Date.parse(w.end)+30000 > now) continue
          if (now > Date.parse(a.fullTime)+48*3600000) throw Error('Grace expired')
          slots.push(await collect(w,token,counted,now))
          save(path,slots)
          completed++
        }
      } catch (e) {
        if (/^X HTTP (401|402|403|429)$|^Request cap reached$/.test(e.message)) throw e
        failed++
      }
    }
    return {completed,failed,used,limit}
  } finally { rmdirSync(lock) }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const token = process.env.X_BEARER_TOKEN
  try {
    if (process.argv[2] === 'probe') {
      console.log('X recent search OK. Posts returned:',await probe(token),'. No posts saved or published.')
    } else if (process.argv[2] === 'collect' && process.env.FANPULSE_PRIVATE_DIR) {
      const result = await batch(process.env.FANPULSE_PRIVATE_DIR,token,Number(process.env.FANPULSE_REQUEST_CAP))
      console.log(JSON.stringify(result))
      if (result.failed) process.exitCode=1
    } else {
      console.log('Offline readiness check. Node',process.versions.node,'Token present:',Boolean(token?.trim()),'Private directory configured:',Boolean(process.env.FANPULSE_PRIVATE_DIR))
    }
  } catch (e) {
    console.error(/^X HTTP \d+$|^Request cap reached$|^Missing X_BEARER_TOKEN$/.test(e.message) ? e.message : 'Check configuration, network, private files and lock.')
    process.exitCode=1
  }
}
