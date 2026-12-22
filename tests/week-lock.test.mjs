import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
import * as scoring from '../src/lib/day-one.ts'
import * as editions from '../src/lib/published-fan-weeks.ts'
import * as season from '../src/lib/player-ballot.ts'

test('competing workers publish once and subsequent reads retain the original inputs', async (t) => {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  const db = {
    $executeRaw: async (sql, ...values) => sqlite.prepare(sql.join('?')).run(...values).changes,
    $queryRaw: async (sql, ...values) => sqlite.prepare(sql.join('?')).all(...values),
  }
  const env = { EPL_REVIEWED_ROUNDS: JSON.stringify([{ week: 16, finishes: { 7: '2026-12-20T18:00:00Z' } }]) }
  let finished = false
  const imports = {
    './day-one.ts': scoring,
    './published-fan-weeks.ts': editions,
    './player-ballot.ts': season,
    './vote-store': { voteDb: () => db },
    './fpl-api': {
      fetchFixtures: async () => [{ id: 7, event: 16, finished, kickoff_time: '2026-12-20T16:00:00Z' }],
    },
  }
  const js = ts.transpileModule(readFileSync(new URL('../src/lib/week-lock.ts', import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  const api = {}
  new Function('exports', 'require', 'process', js)(api, (k) => imports[k], { env })
  let now = Date.parse('2026-12-21T17:59:59Z')
  t.mock.method(Date, 'now', () => now)
  await api.runLocks()
  assert.equal(await api.readLock(16), null)
  finished = true
  await api.runLocks()
  assert.equal(await api.readLock(16), null)
  now += 1000
  await Promise.all([api.runLocks(), api.runLocks()])
  const original = await api.readLock(0)
  assert.equal(original.totw.length, 11)
  assert.equal(original.due, now)
  now += 100000
  await api.runLocks()
  assert.deepEqual(await api.readLock(16), original)
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM WeeklyLock').get().n, 1)
})
