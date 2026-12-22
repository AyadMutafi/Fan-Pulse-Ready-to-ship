import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import * as scoring from '../src/lib/day-one.ts'
import * as editions from '../src/lib/published-fan-weeks.ts'
import * as season from '../src/lib/player-ballot.ts'

const week = editions.publishedFanWeeks.find((w) => w.matchweek === 16)
const round = { week: 16, finishes: { 1: '2026-12-19T20:01:00Z', 2: '2026-12-20T20:04:22Z' } }
const due = Date.parse(round.finishes[2]) + scoring.day

assert.ok(week, 'MW16 reviewed edition must exist')

test('buildPool and pickBoards reproduce snapshot output exactly', () => {
  const frozen = scoring.snapshot(week, round, [], due, due)
  assert.ok(frozen)
  const boards = scoring.pickBoards(scoring.buildPool(week, round, []))
  assert.deepEqual(boards.totw, frozen.totw)
  assert.deepEqual(boards.flops, frozen.flops)
})

test('provisional boards exist before the freeze with the same selection', () => {
  const live = scoring.provisionalBoards(week, round, [], due - 60_000)
  assert.ok(live)
  assert.equal(live.provisional, true)
  assert.equal(live.lockedAt, undefined)
  assert.equal(live.due, undefined)
  const frozen = scoring.snapshot(week, round, [], due, due)
  assert.ok(frozen)
  assert.deepEqual(live.totw.map((p) => p.playerId), frozen.totw.map((p) => p.playerId))
  assert.deepEqual(live.flops.map((p) => p.playerId), frozen.flops.map((p) => p.playerId))
  assert.equal(new Set([...live.totw, ...live.flops].map((p) => p.playerId)).size, 22)
})

test('ambiguous ballots are dropped from the provisional pool like the frozen one', () => {
  const p = week.players[0]
  const votes = [
    { name: p.name, club: p.clubCode, player: 1, mood: 'Outstanding' },
    { name: p.name, club: p.clubCode, player: 2, mood: 'Dreadful' },
  ]
  const live = scoring.provisionalBoards(week, round, votes, due - 60_000)
  assert.ok(live)
  const row = live.pool.find((r) => r.playerId === p.playerId)
  assert.ok(row)
  // Two different voter identities map to one player — ambiguous, votes dropped.
  assert.equal(row.stats.T, p.posts.length)
})

test('buildProvisional serves finished weeks read-only and memoizes', async (t) => {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  const db = {
    $executeRaw: async (sql, ...values) => sqlite.prepare(sql.join('?')).run(...values).changes,
    $queryRaw: async (sql, ...values) => sqlite.prepare(sql.join('?')).all(...values),
  }
  let finished = false
  const imports = {
    './day-one.ts': scoring,
    './published-fan-weeks.ts': editions,
    './player-ballot.ts': season,
    './vote-store': { voteDb: () => db },
    './fpl-api': {
      fetchFixtures: async () => [
        { id: 1, event: 16, finished, kickoff_time: '2026-12-19T15:00:00Z' },
        { id: 2, event: 16, finished, kickoff_time: '2026-12-20T16:30:00Z' },
        { id: 3, event: 17, finished: false, kickoff_time: '2026-12-27T15:00:00Z' },
      ],
    },
  }
  const js = ts.transpileModule(readFileSync(new URL('../src/lib/week-lock.ts', import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  const api = {}
  new Function('exports', 'require', 'process', js)(api, (k) => imports[k], { env: {} })
  let now = Date.parse('2026-12-21T17:00:00Z')
  t.mock.method(Date, 'now', () => now)
  assert.equal(await api.buildProvisional(16), null)
  finished = true
  now += 61_000
  const live = await api.buildProvisional(16)
  assert.ok(live)
  assert.equal(live.totw.length, 11)
  assert.equal(live.flops.length, 11)
  assert.equal(live.provisional, true)
  assert.equal(await api.buildProvisional(17), null)
  assert.equal(await api.buildProvisional(0), null)
  const again = await api.buildProvisional(16)
  assert.equal(again, live)
  // Read-only guarantee: not a single lock row may be written.
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM WeeklyLock').get().n, 0)
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM WeeklyTiming').get().n, 0)
})
