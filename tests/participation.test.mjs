import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import * as crypto from 'node:crypto'
import ts from 'typescript'
import { PrismaClient } from '@prisma/client'
import * as lib from '../src/lib/participation.ts'

test('weekly participation requires a sourced excerpt and a valid post', () => {
  const row = {
    playerId: 'a',
    stats: { T: 5, P: 3, N: 2 },
    quote: 'test',
    playerPosts: 5,
    sentiment: 60,
    evidenceUrl: 'https://www.reddit.com/r/soccer/comments/abc/comment/xyz/',
  }
  assert.deepEqual(
    lib
      .weeklyChoices([
        row,
        { ...row, quote: '' },
        { ...row, evidenceUrl: null },
        { ...row, evidenceUrl: 'https://example.org' },
      ])
      .map((p) => p.id),
    ['a'],
  )
})
for (const shape of lib.shapes)
  test(shape + ' requires eleven distinct eligible picks in position', () => {
    const pool = lib.slots(shape).map((role, i) => ({ id: String(i), name: String(i), club: 'ABC', role }))
    const ids = pool.map((p) => p.id)
    assert.equal(lib.compareXI(shape, ids, pool, ['0 · ABC']).overlap, 1)
    assert.equal(lib.compareXI(shape, [...ids].reverse(), pool, []), null)
    ids[1] = ids[2]
    assert.equal(lib.compareXI(shape, ids, pool, []), null)
    delete ids[1]
    assert.equal(lib.compareXI(shape, ids, pool, []), null)
  })

test('context poll uses SQLite upserts, rejects unknown reports and returns exact context counts', async () => {
  const dir = mkdtempSync(tmpdir() + '/poll-')
  const db = new PrismaClient({ datasourceUrl: 'file:' + dir + '/test.db' })
  const target = 'https://example.org/report'
  const imports = {
    'node:crypto': crypto,
    'next/server': {
      NextResponse: { json: (body, o) => ({ ...body, status: o?.status ?? 200, cookies: { set() {} } }) },
    },
    '@/lib/participation': lib,
    '@/lib/vote-store': { voteDb: () => db },
    '@/lib/rate-limit': { getClientIp: () => '', rateLimit: () => ({ ok: true }) },
    '@/lib/transfer-pulse/reviewed-reports': { recentReports: () => [{ url: target }] },
    '@/lib/fpl-api': {
      fetchFixtures: async () =>
        [1, 2, 3].map((id) => ({
          id,
          finished: id !== 2,
          team_h_score: 1,
          team_a_score: 0,
          kickoff_time: id === 3 ? '2026-11-01' : '2026-12-01',
        })),
    },
    '@/lib/fixture-result': await import('../src/lib/fixture-result.ts'),
  }
  const handlers = {}
  const { outputText } = ts.transpileModule(readFileSync('src/app/api/reactions/route.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  new Function('exports', 'require', 'Date', outputText)(
    handlers,
    (k) => imports[k],
    class extends Date {
      static now() {
        return Date.parse('2026-12-02')
      }
    },
  )
  const post = (vote, id = crypto.randomUUID(), url = target) =>
    handlers.POST({
      headers: new Headers({ 'content-type': 'application/json', 'x-fanpulse-ballot': '1' }),
      cookies: { get: () => ({ value: id }) },
      json: async () => ({ kind: typeof url === 'number' ? 'match' : 'report', target: url, vote }),
    })
  try {
    const id = crypto.randomUUID()
    assert.equal((await post('yes', id, 1)).total, 1)
    assert.equal((await post('no', id, 1)).vote, 'yes')
    assert.deepEqual((await handlers.GET({headers:new Headers()})).totals['2026-27:match:1'],[1,0,0])
    for (const target of [2, 3, 4]) assert.equal((await post('yes', id, target)).status, 422)
    assert.equal((await post('bad')).status, 400)
    assert.equal((await post('yes', id, target + '2')).status, 422)
    assert.equal((await post('yes', id)).total, 1)
    assert.equal((await post('no', id)).total, 1)
    for (let i = 2; i < 20; i++) assert.deepEqual((await post('yes')).counts, [i-1,0,1])
    assert.deepEqual((await post('mixed')).counts, [18, 1, 1])
  } finally {
    await db.$disconnect()
    rmSync(dir, { recursive: true })
  }
})

test('badge hosts are allowed by the production image policy', async () => {
  const { leagueBadge } = await import('../src/lib/totw-crests.ts')
  const policy = readFileSync('next.config.ts', 'utf8')
    .split('\n')
    .find((line) => line.includes('img-src '))
  for (const code of ['BHA', 'BOU', 'HUL', 'COV', 'IPS', 'SUN'])
    assert.ok(policy.includes(new URL(leagueBadge(code)).origin))
})
