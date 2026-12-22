import test from 'node:test'
import assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import ts from 'typescript'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as feed from '../src/lib/round-feeds.ts'
import * as scoring from '../src/lib/day-one.ts'
import * as editions from '../src/lib/published-fan-weeks.ts'
import * as season from '../src/lib/player-ballot.ts'
const game = { id: 7, event: 16, finished: true, kickoff_time: '2026-12-20T16:00:00Z', team_h: 1, team_a: 2 }
const teams = [
  { id: 1, name: 'Fulham' },
  { id: 2, name: 'Leeds United' },
]
const ft = '2026-12-20T17:58:34.000Z'
const due = Date.parse(ft) + 86400000
const event = {
  league_id: 8,
  state_id: 5,
  starting_at_timestamp: Date.parse(game.kickoff_time) / 1000,
  participants: teams.map((t, i) => ({ name: t.name, meta: { location: i ? 'away' : 'home' } })),
  periods: [{ type_id: 2, ended: Date.parse(ft) / 1000 }],
}
const elements = [{ id: 1, team: 1, first_name: 'Bernd', second_name: 'Leno', web_name: 'Leno' }]
const codes = new Map([[1, { code: 'FUL' }]])
const rows = [0, -1, 0, 20].map((bps, i) => ({
  id: i + 1,
  stats: { bps },
  explain: [{ fixture: 7, stats: [{ identifier: 'minutes', value: 90 }] }],
}))
test('FT requires single exact match, completed second half and correct teams', () => {
  assert.equal(feed.finish(game, teams, [event], due), ft)
  for (const bad of [
    [event, event],
    [{ ...event, state_id: 2 }],
    [{ ...event, periods: [{ type_id: 2, ended: null }] }],
    [{ ...event, league_id: 9 }],
  ]) {
    assert.equal(feed.finish(game, teams, bad, due), null)
  }
  assert.equal(feed.finish({ ...game, team_h: 2, team_a: 1 }, teams, [event], due), null)
})
test('official BPS includes negative and zero, ties share percentile and ambiguous identities fail closed', () => {
  const edition = editions.publishedFanWeeks.find((w) => w.matchweek === 16)
  assert.equal(feed.performance(edition, [game], elements, codes, rows)['FUL-bernd-leno'].value, 5)
  const double = rows.map((r) => ({ ...r, explain: [...r.explain, { fixture: 9, stats: [] }] }))
  assert.deepEqual(feed.performance(edition, [game], elements, codes, double), {})
  const fixture = {
    ...game,
    stats: [{ identifier: 'bps', h: [{ element: 1, value: 10 }], a: [{ element: 2, value: 20 }] }],
  }
  assert.equal(feed.performance(edition, [fixture], elements, codes, double)['FUL-bernd-leno'].value, 0)
  assert.deepEqual(feed.performance(edition, [game], [...elements, ...elements], codes, rows), {})
})
test('automated feed to Prisma lock survives worker restart and retry without weekly config', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'weekly-'))
  const db = new PrismaClient({ datasources: { db: { url: 'file:' + join(dir, 'weekly.db') } } })
  t.after(async () => {
    await db.$disconnect()
    rmSync(dir, { recursive: true, force: true })
  })
  let now = due - 1,
    calls = 0
  t.mock.method(Date, 'now', () => now)
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls++
    if (url.startsWith('https://api.sportmonks.com/')) return Response.json({ data: [event] })
    assert.equal(url, feed.liveUrl(16))
    return Response.json({ elements: rows })
  })
  const imports = {
    './day-one.ts': scoring,
    './round-feeds.ts': feed,
    './player-ballot.ts': season,
    './published-fan-weeks.ts': editions,
    './vote-store': { voteDb: () => db },
    './fpl-api': {
      fetchFixtures: async () => [game],
      fetchBootstrap: async () => ({ teams, elements }),
      resolveTeamCodes: () => codes,
    },
  }
  const js = ts.transpileModule(readFileSync(new URL('../src/lib/week-lock.ts', import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  function worker() {
    const api = {}
    new Function('exports', 'require', 'process', js)(api, (k) => imports[k], {
      env: { SPORTMONKS_API_TOKEN: 'test' },
    })
    return api
  }
  await worker().runLocks()
  assert.equal((await worker().storedRound(16)).finishes[7], ft)
  assert.equal(await worker().readLock(16), null)
  now++
  await worker().runLocks()
  const lock = await worker().readLock(16)
  assert.equal(lock.due, due)
  const p = lock.pool.find((p) => p.playerId === 'FUL-bernd-leno')
  assert.equal(p.stats.epl, 50)
  assert.equal(p.stats.final, 63.125)
  await worker().runLocks()
  assert.deepEqual(await worker().readLock(16), lock)
  assert.equal(calls, 2)
  assert.equal(await worker().reserveReads(0), false)
  const reservations = await Promise.all([worker().reserveReads(10), worker().reserveReads(10)])
  assert.equal(reservations.filter(Boolean).length, 1)
  assert.equal(await worker().reserveReads(10), false)
})
