// Private origin rechecks only. No votes, scores, post bodies or publication.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { calendar, cycle, decode, empty, read } from './free-round.mjs'
import { folder, save, instances } from './backfill.mjs'
import { inspect } from './candidate-audit.mjs'
import { targetOpinion } from './target-opinion.mjs'
import { postIdentity } from '../src/lib/fan-xi.ts'

const digest = x => createHash('sha256').update(x).digest('hex')
const hosts = new Set([...instances,'c.im','masto.es'])
const sky = 'https://public.api.bsky.app/xrpc/app.bsky.feed.getPosts?'
const load = path => JSON.parse(readFileSync(path,'utf8'))

// Never fetch an arbitrary checkpoint URL. These are origin instances of
// already collected public statuses, not additional discovery feeds.
export function origin(item) {
  if (item.platform === 'Bluesky') {
    const m = /^https:\/\/bsky\.app\/profile\/(did:(?:plc:[a-z2-7]{24}|web:[a-z0-9-]+(?:\.[a-z0-9-]+)+))\/post\/([a-z0-9]{13})$/.exec(item.url)
    if (m) return 'at://' + m[1] + '/app.bsky.feed.post/' + m[2]
  }
  if (item.platform === 'Mastodon') {
    const m = /^https:\/\/([a-z0-9.-]+)\/(?:@[\w.-]+|users\/[\w.-]+\/statuses)\/(\d{1,24})$/.exec(item.url)
    if (m && hosts.has(m[1])) return 'https://' + m[1] + '/api/v1/statuses/' + m[2]
  }
}

export async function assess(item, raw, fixture, end, week=18) {
  if (![17,18].includes(week)) throw Error('Unsupported week')
  if (!origin(item) || !raw) return 'unavailable'
  const skyPost = item.platform === 'Bluesky'
  if (skyPost ? raw.uri !== origin(item) || raw.author?.labels?.length ||
      raw.record?.$type !== 'app.bsky.feed.post' || !raw.cid :
      String(raw.id) !== item.url.split('/').at(-1) || raw.quote || raw.spoiler_text)
    return 'restrictedOrMismatch'
  const post = decode(item.platform, raw)
  if (!post || !item.contentHash || !item.player) return 'changedOrRestricted'
  if (skyPost) {
    if (raw.embed?.record || raw.record.embed?.record) return 'quoted'
    post.indexed = Date.parse(raw.indexedAt)
  } else if (!post.author.includes('@')) {
    const fq = post.author+'@'+new URL(post.url).hostname
    if (digest('2026/'+week+'/Mastodon/'+fq)===item.author) post.author=fq
  }
  const match = inspect(item,post,fixture,end,2026,week)
  if (match!=='matched') return match
  const language = String(post.language??'').toLowerCase().split('-')[0]
  if (language !== item.language) return 'needsReview'
  const {suggestion:signal} = await targetOpinion(post.text,item,fixture,null)
  if (!['positive','negative'].includes(signal)) return 'needsReview'
  // A sentiment suggestion is never evidence, even when both passes agree.
  return signal === 'positive' ? 'positiveLead' : 'negativeLead'
}

export async function verify(dir, budget=6, request=read, week=18) {
  if (![17,18].includes(week)) throw Error('Unsupported week')
  const path = join(dir,'2026-'+week+'.json')
  folder(dir)
  const artifacts = ['checks','summary','review'].map(kind=>join(dir,'mw'+week+'-origin-'+kind+'.json'))
  if (!existsSync(path)) {
    for (const file of artifacts) if (existsSync(file)) unlinkSync(file)
    return
  }
  const state = load(path)
  if (state.season !== 2026 || state.week !== week || state.reviewOnly !== true)
    throw Error('Invalid weekly discovery file')
  const items = state.items.filter(i => ['Mastodon','Bluesky'].includes(i.platform))
  const [file,summaryPath,queuePath] = artifacts
  const cache = existsSync(file) ? load(file) : {}
  const now = Date.now()
  // A completed post-cutoff audit needs no more requests for an unchanged checkpoint.
  const aliases = join(dir,'aliases.json')
  const extra = existsSync(aliases)?load(aliases):{}
  const fingerprint = digest(JSON.stringify([4,week,items,state.signature,state.timing?.cutoff,extra]))
  if (existsSync(summaryPath) && existsSync(queuePath)) {
    const old = load(summaryPath)
    if (old.week===week && old.cutoff===state.timing?.cutoff && old.cutoff && old.asOf && Date.parse(old.asOf)>old.cutoff &&
        load(queuePath).fingerprint===fingerprint &&
        Object.values(old.counts).every(row=>!row.pending && !row.readFailed)) return old
  }
  const {boot,fixtures,season} = await calendar(request)
  const games = fixtures.filter(f=>f.event===week)
  if (season!==2026 || games.length!==10) throw Error('Invalid calendar')
  const fresh = empty(2026,week)
  let work
  await cycle(boot,games,fresh,[],request,now,extra,null,false,
    result=>{ work=result.work })
  if (fresh.pending.length || games.every(g=>g.finished) && !fresh.timing)
    throw Error('Missing appearance or cutoff data')
  if (fresh.signature !== state.signature || !fresh.timing || fresh.timing.cutoff !== state.timing?.cutoff)
    throw Error('Round changed or missing cutoff')
  const end = Math.min(fresh.timing?.cutoff??now,now)
  const phase = digest(JSON.stringify([4,week,fresh.signature,fresh.timing?.cutoff,fresh.players,work[0]?.aliases,
    extra,end<now]))
  const jobs = []
  const seen = new Set()
  for (const item of items) {
    const id = digest(JSON.stringify([phase,item]))
    const keys = [item.url,item.hash,item.player+'/'+item.author]
    const duplicate = keys.some(k=>seen.has(k))
    keys.forEach(k=>seen.add(k))
    const target = origin(item)
    const prior = cache[id]
    const status = duplicate?'duplicate':!target?'unsupported':
      !item.player||!item.contentHash?'missingCheckpointIdentity':
      prior && (prior.status!=='readFailed'||prior.tries>=3) ? prior.status : 'pending'
    jobs.push({id,item,target,status})
  }
  const pending = jobs.filter(j=>j.status==='pending')
  const batches = pending.filter(j=>j.item.platform==='Mastodon').map(j=>[j])
  const blue = pending.filter(j=>j.item.platform==='Bluesky')
  for (let i=0;i<blue.length;i+=25) batches.push(blue.slice(i,i+25))
  const report = () => {
    const counts = {Mastodon:{},Bluesky:{}}
    for (const {item,status} of jobs) {
      const row = counts[item.platform]
      row[status] = (row[status]??0)+1
    }
    const leads = jobs.filter(j=>['positiveLead','negativeLead'].includes(j.status))
    const checks = jobs.map(j=>cache[j.id]?.checked).filter(Number.isFinite)
    const summary = {week,asOf:new Date(now),lastRead:checks.length?new Date(Math.max(...checks)):null,
      playersWithLeads:new Set(leads.map(j=>j.item.player)).size,cutoff:fresh.timing?.cutoff??null,
      reviewOnly:true,counts,recognized:items.filter(i=>postIdentity(i.url)).length,promoted:0}
    save(summaryPath,summary)
    save(queuePath,{fingerprint,asOf:summary.asOf,leads:leads.map(({item,status})=>({
      url:item.url,player:item.player,fixture:item.fixture,status
    }))})
    return summary
  }
  const blocked = new Set()
  let failures = 0
  for (const batch of batches) {
    const isSky = batch[0].item.platform==='Bluesky'
    const url = isSky ? sky+new URLSearchParams(batch.map(j=>['uris',j.target])) : batch[0].target
    const host = new URL(url).host
    if (blocked.has(host)) continue
    if (budget--<=0 || failures>=3) break
    await delay(800)
    try {
      const result = await request(url)
      if (isSky && !Array.isArray(result?.posts)) throw Error('Invalid response')
      for (const job of batch) {
        const hits = isSky ? result.posts.filter(p=>p?.uri===job.target) : [result]
        const raw = hits.length===1 ? hits[0] : undefined
        job.status = await assess(job.item,raw,work.find(w=>w.id===job.item.fixture),end,week)
      }
    } catch (error) {
      failures++
      if (/HTTP (401|403|429)/.test(error.message)) blocked.add(host)
      for (const job of batch) job.status='readFailed'
    }
    for (const job of batch) cache[job.id]={status:job.status,checked:Date.now(),tries:(cache[job.id]?.tries??0)+1}
    save(file,cache)
    report()
  }
  return report()
}
// Keep the existing six-origin-request budget across both weeks. A failed
// round cannot prevent the other round from checkpointing.
export async function verifyBoth(dir,request=read) {
  const failures=[]
  for (const week of [18,17]) {
    try { await verify(dir,3,request,week) }
    catch { failures.push(week) }
  }
  if (failures.length) throw Error('Origin check failed for MW '+failures.join(', '))
}

if (import.meta.main) {
  const week = Number(process.argv[2] ?? 18)
  const summary = await verify(process.env.FP_PRIVATE_DIR || join(homedir(),'.fanpulse-review'),40,read,week)
  if (!summary) throw Error('Weekly checkpoint missing')
  console.log(JSON.stringify(summary))
}
