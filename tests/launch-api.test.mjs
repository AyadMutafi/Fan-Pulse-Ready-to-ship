import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'

// Exercise the route handlers without keys, storage writes or provider calls.
function load(path, imports = {}) {
  const file = new URL('../src/' + path + '.ts', import.meta.url)
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports = {}
  vm.runInNewContext(outputText, {
    exports,
    Date,
    URL,
    process: { uptime: () => 10 },
    require(name) {
      assert.ok(Object.hasOwn(imports, name), 'Unexpected dependency ' + name)
      return imports[name]
    },
  })
  return exports
}

const routes = {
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
  const route = load('app/api/health/route', { ...routes, '@/lib/db': { db } })
  assert.equal((await route.GET(request())).status, 200)
  db.wCStage.count = async () => {
    throw new Error('simulated failure')
  }
  const result = await route.GET(request())
  assert.equal(result.status, 503)
  assert.equal((await result.json()).status, 'degraded')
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
      '@/lib/captain-pulse': load('lib/captain-pulse'),
      '@/lib/differential-finder': load('lib/differential-finder'),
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
