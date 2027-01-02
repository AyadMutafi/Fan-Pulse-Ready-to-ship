import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import * as runtime from 'react/jsx-runtime'

// Exercise the route handlers without keys, storage writes or provider calls.
function load(path, imports = {}) {
  const file = new URL('../src/' + path + (path.endsWith('.tsx') ? '' : '.ts'), import.meta.url)
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file.pathname,
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  })
  const exports = {}
  vm.runInNewContext(outputText, {
    exports,
    Date,
    URL,
    process: { env: {}, uptime: () => 10 },
    require(name) {
      assert.ok(Object.hasOwn(imports, name), 'Unexpected dependency ' + name)
      return imports[name]
    },
  })
  return exports
}

const routes = {
  '@/lib/pipeline-read': { healthSummary: async () => ({
    latestPublishedFanWeek: 16, latestLockedWeek: null, newestFinishedWeek: 18, staleWeeks: [17,18],
  }) },
  '../../../../package.json': { default: { version: 'test' } },
  'next/server': { NextResponse: Response },
  '@/lib/rate-limit': {
    getClientIp(req) {
      assert.ok(req instanceof Request)
      return 'test'
    },
    rateLimit: () => ({ ok: true }),
  },
}
const request = () => new Request('http://localhost/api/test')

test('health checks the supplied request and reports a failed database as degraded', async () => {
  const db = { wCStage: { count: async () => 0 } }
  const route = load('app/api/health/route', { ...routes, '@/lib/db': { db }, '@/lib/vote-store': { voteDb: () => db } })
  const healthy = await route.GET(request())
  assert.equal(healthy.status, 200)
  const body = await healthy.json()
  assert.equal(body.latestPublishedFanWeek, 16)
  assert.equal(body.latestLockedWeek, null)
  assert.equal(body.newestFinishedWeek, 18)
  assert.deepEqual(body.staleWeeks, [17,18])
  db.wCStage.count = async () => {
    throw new Error('simulated failure')
  }
  const result = await route.GET(request())
  assert.equal(result.status, 503)
  assert.equal((await result.json()).status, 'degraded')
})

test('health fails if the vote database is unreachable even when local SQLite works', async () => {
  const db = { wCStage: { count: async () => 0 } }
  const remote = { $queryRaw: async () => [] }
  const route = load('app/api/health/route', {
    ...routes, '@/lib/db': { db }, '@/lib/vote-store': { voteDb: () => remote },
  })
  assert.equal((await (await route.GET(request())).json()).voteStorage, 'turso')
  remote.$queryRaw = async () => { throw Error('offline') }
  assert.equal((await route.GET(request())).status, 503)
})

for (const path of ['captain-pulse', 'differentials']) {
  test(path + ' requires votes for this club and preserves measured neutral', async () => {
    const votes = []
    const players = ['ARS', 'MCI'].map((teamCode, fplId) => ({
      fplId,
      teamCode,
      form: 10,
      ownershipPct: 6,
      totalPoints: 120,
      webName: 'Test player',
    }))
    const db = {
      fPLPlayer: { findMany: async () => players },
      fanVote: { findMany: async () => votes },
    }
    const route = load('app/api/fpl/' + path + '/route', {
      ...routes,
      '@/lib/db': { getDb: () => db },
      '@/lib/vote-store': { voteDb: () => db },
      '@/lib/captain-pulse': load('lib/captain-pulse', { './fan-mood': load('lib/fan-mood', { './fan-rating': load('lib/fan-rating', { './validate-x-url.ts': load('lib/validate-x-url') }) }) }),
      '@/lib/differential-finder': load('lib/differential-finder', { './fan-mood': load('lib/fan-mood', { './fan-rating': load('lib/fan-rating', { './validate-x-url.ts': load('lib/validate-x-url') }) }) }),
    })
    const get = async () => (await route.GET(request())).json()
    assert.deepEqual((await get()).candidates, [])
    votes.push({ teamCode: 'ARS', score: 25 }, { teamCode: 'ARS', score: 75 })
    const data = await get()
    assert.equal(data.candidates.length, 1)
    assert.equal(data.candidates[0].teamCode, 'ARS')
    assert.equal(data.candidates[0].voteCount, 2)
    assert.equal(data.candidates[0].fanSentiment, 50)
  })
}

test('scanner strings and feed objects both reach the scorer as actual text', async () => {
  let payload
  const provider = {
    chat: async (messages) => {
      payload = JSON.parse(messages[1].content)
      return {
        ok: true,
        content: JSON.stringify([
          { i: 0, s: 75 },
          { i: 1, s: 0 },
        ]),
      }
    },
  }
  const scorer = load('lib/ai/sentiment', {
    './providers/grok': provider,
    './providers/cerebras': {},
    './providers/groq': {},
    './providers/zai': {},
  })
  const result = await scorer.scoreSentiment(['first reaction', { content: 'second reaction' }])
  assert.deepEqual(payload, [
    { i: 0, t: 'first reaction' },
    { i: 1, t: 'second reaction' },
  ])
  assert.equal(result.analyses[0].sentiment, 75)
  assert.equal(result.analyses[1].sentiment, 0)
})

test('43 stays below average on both Fantasy surfaces, even with excellent form', () => {
  const mood = load('lib/fan-mood', { './fan-rating': load('lib/fan-rating', { './validate-x-url.ts': load('lib/validate-x-url') }) })
  const d = load('lib/differential-finder', { './fan-mood': mood })
  const c = load('lib/captain-pulse', { './fan-mood': mood })
  for (const [score, emoji] of [
    [0, '🤢'], [15, '😫'], [25, '😖'], [35, '😕'], [43, '🙁'], [50, '😬'],
    [65, '👍'], [70, '🍿'], [80, '🔥'], [90, '🤩'],
  ]) {
    assert.equal(c.sentimentToEmoji(score), emoji)
    assert.equal(d.differentialSentimentToEmoji(score), emoji)
    for (const differentialType of ['risk', 'differential']) {
      const reason = d.getDifferentialReason({
        form: 10,
        totalPoints: 200,
        fanSentiment: score,
        ownershipPct: 10,
        differentialType,
      })
      assert.ok(reason.includes(mood.fanMood(score).label))
      if (score < 65) assert.doesNotMatch(reason, /bullish|excited/i)
    }
  }
  assert.equal(mood.fanMood(null), null)
})

const panel = load('components/TransferReactions.tsx', { 'react/jsx-runtime': runtime }).default
const render = (sample) => renderToStaticMarkup(createElement(panel, { sample }))
const sample = {
  status: 'Fresh',
  start: '2026-12-04',
  end: '2026-12-11',
  distinctContributors: 2,
  k: 3,
  counts: [0, 0, 0, 3],
}

test('absent, zero, stale or inconsistent samples cannot express a transfer opinion', () => {
  for (const input of [
    undefined,
    { ...sample, k: 0, counts: [0, 0, 0, 0] },
    { ...sample, status: 'Stale' },
    { ...sample, k: 5 },
  ]) {
    assert.equal(render(input), '')
    assert.doesNotMatch(render(input), /bullish|bearish|excited|neutral|0%/i)
  }
})

test('measured neutral displays an explicit total and known sample context', () => {
  const text = render(sample)
  assert.match(text, /Neutral 3\/3/)
  assert.match(text, /2026-12-04 to 2026-12-11/)
  assert.match(text, /2 distinct contributors/)
  assert.doesNotMatch(text, /Bullish|Bearish|Excited/)
})

test('unknown or impossible contributor counts stay hidden without losing measured reactions', () => {
  for (const distinctContributors of [null, 0, 4]) {
    const text = render({ ...sample, distinctContributors })
    assert.match(text, /Neutral 3\/3/)
    assert.doesNotMatch(text, /contributor|unavailable/i)
  }
})
