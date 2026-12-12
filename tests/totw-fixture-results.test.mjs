import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'

// Issue #17 replay, following the loader convention in tests/launch-api.test.mjs.
// Season totals cannot establish player events in a fixture: this module maps
// completed-fixture scorelines to per-club results and nothing else. The
// generator's matchInfo is built exclusively from formatClubResults output,
// so a player goal count can never appear next to a single-fixture scoreline.
function load(path) {
  const file = new URL('../src/' + path, import.meta.url)
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file.pathname,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  })
  const exports = {}
  vm.runInNewContext(outputText, { exports })
  return exports
}

const { getClubResults, formatClubResults } = load('lib/totw-fixture-results')

test('a goalless fixture yields one honest result per side', () => {
  const results = getClubResults([
    { homeTeamCode: 'BHA', awayTeamCode: 'NFO', homeScore: 0, awayScore: 0 },
  ])
  assert.deepEqual(results.get('BHA'), [
    { goalsFor: 0, goalsAgainst: 0, opponent: 'NFO', result: 'D' },
  ])
  assert.deepEqual(results.get('NFO'), [
    { goalsFor: 0, goalsAgainst: 0, opponent: 'BHA', result: 'D' },
  ])
  // The MW14 Groß/De Cuyper case from issue #17: Brighton scored 0, so no
  // per-player goal claim can be attached to this fixture by this module.
  assert.equal(formatClubResults(results.get('BHA')), '0–0 D vs NFO')
})

test('wins, losses and draws derive per side from the same scoreline', () => {
  const results = getClubResults([
    { homeTeamCode: 'HUL', awayTeamCode: 'BOU', homeScore: 2, awayScore: 0 },
    { homeTeamCode: 'MUN', awayTeamCode: 'COV', homeScore: 1, awayScore: 3 },
    { homeTeamCode: 'LIV', awayTeamCode: 'EVE', homeScore: 2, awayScore: 2 },
  ])
  assert.deepEqual(results.get('HUL'), [
    { goalsFor: 2, goalsAgainst: 0, opponent: 'BOU', result: 'W' },
  ])
  assert.deepEqual(results.get('BOU'), [
    { goalsFor: 0, goalsAgainst: 2, opponent: 'HUL', result: 'L' },
  ])
  assert.deepEqual(results.get('MUN'), [
    { goalsFor: 1, goalsAgainst: 3, opponent: 'COV', result: 'L' },
  ])
  assert.deepEqual(results.get('COV'), [
    { goalsFor: 3, goalsAgainst: 1, opponent: 'MUN', result: 'W' },
  ])
  assert.equal(results.get('LIV')[0].result, 'D')
  assert.equal(results.get('EVE')[0].result, 'D')
})

test('missing or malformed scores are skipped, never coerced', () => {
  const results = getClubResults([
    { homeTeamCode: 'ARS', awayTeamCode: 'CHE', homeScore: null, awayScore: null },
    { homeTeamCode: 'WHU', awayTeamCode: 'CRY', homeScore: 2, awayScore: 1 },
  ])
  assert.equal(results.has('ARS'), false)
  assert.equal(results.has('CHE'), false)
  assert.deepEqual(results.get('WHU'), [
    { goalsFor: 2, goalsAgainst: 1, opponent: 'CRY', result: 'W' },
  ])
})

test('a double gameweek keeps each fixture as its own result', () => {
  const results = getClubResults([
    { homeTeamCode: 'BRE', awayTeamCode: 'MCI', homeScore: 1, awayScore: 1 },
    { homeTeamCode: 'MCI', awayTeamCode: 'BRE', homeScore: 3, awayScore: 0 },
  ])
  const bre = results.get('BRE')
  const mci = results.get('MCI')
  assert.equal(bre.length, 2)
  assert.equal(mci.length, 2)
  assert.equal(formatClubResults(bre), '1–1 D vs MCI · 0–3 L vs MCI')
  assert.equal(formatClubResults(mci), '1–1 D vs BRE · 3–0 W vs BRE')
})

test('formatClubResults renders nothing without results', () => {
  assert.equal(formatClubResults(), '')
  assert.equal(formatClubResults([]), '')
})
