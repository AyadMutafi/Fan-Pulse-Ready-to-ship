import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const output = mkdtempSync(join(tmpdir(), 'epl-club-coverage-'))
// PR #11 convention: strict compilation before testing emitted JavaScript.
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--strict', '--target', 'es2022',
  '--module', 'commonjs', '--skipLibCheck', '--outDir', output,
  'src/lib/epl-clubs.ts', 'src/lib/epl-teams.ts'], { cwd: root, stdio: 'pipe' })
const { EPL_CLUBS, findEPLClub } = require(join(output, 'epl-clubs.js'))
const { EPL_TEAMS } = require(join(output, 'epl-teams.js'))
after(() => rmSync(output, { recursive: true, force: true }))

// Audit snapshot of PR #12's complete 26-player R1-c table at
// 940b0e59b1fd4afbee2a3e043429f43f4f4b3b88:docs/specs/r1-fans-choice-race.md.
// Explicit snapshot avoids requiring an unmerged branch/network at test runtime.
// Re-audit this table when the approved whitelist changes; not a current roster claim.
const coverage = [
  {"player": "Erling Haaland", "club": "Manchester City", "code": "MCI", "inDictionary": true},
  {"player": "Declan Rice", "club": "Arsenal", "code": "ARS", "inDictionary": true},
  {"player": "Gabriel Magalhães", "club": "Arsenal", "code": "ARS", "inDictionary": true},
  {"player": "Bruno Fernandes", "club": "Manchester United", "code": "MUN", "inDictionary": true},
  {"player": "William Saliba", "club": "Arsenal", "code": "ARS", "inDictionary": true},
  {"player": "Bukayo Saka", "club": "Arsenal", "code": "ARS", "inDictionary": true},
  {"player": "David Raya", "club": "Arsenal", "code": "ARS", "inDictionary": true},
  {"player": "Martin Ødegaard", "club": "Arsenal", "code": "ARS", "inDictionary": true},
  {"player": "Viktor Gyökeres", "club": "Arsenal", "code": "ARS", "inDictionary": true},
  {"player": "Virgil van Dijk", "club": "Liverpool", "code": "LIV", "inDictionary": true},
  {"player": "Alisson Becker", "club": "Liverpool", "code": "LIV", "inDictionary": true},
  {"player": "Florian Wirtz", "club": "Liverpool", "code": "LIV", "inDictionary": true},
  {"player": "Alexander Isak", "club": "Liverpool", "code": "LIV", "inDictionary": true},
  {"player": "Alexis Mac Allister", "club": "Liverpool", "code": "LIV", "inDictionary": true},
  {"player": "Dominik Szoboszlai", "club": "Liverpool", "code": "LIV", "inDictionary": true},
  {"player": "Gianluigi Donnarumma", "club": "Manchester City", "code": "MCI", "inDictionary": true},
  {"player": "Rúben Dias", "club": "Manchester City", "code": "MCI", "inDictionary": true},
  {"player": "Phil Foden", "club": "Manchester City", "code": "MCI", "inDictionary": true},
  {"player": "Rayan Cherki", "club": "Manchester City", "code": "MCI", "inDictionary": true},
  {"player": "Antoine Semenyo", "club": "Manchester City", "code": "MCI", "inDictionary": true},
  {"player": "Cole Palmer", "club": "Chelsea", "code": "CHE", "inDictionary": true},
  {"player": "Moisés Caicedo", "club": "Chelsea", "code": "CHE", "inDictionary": true},
  {"player": "Estêvão", "club": "Chelsea", "code": "CHE", "inDictionary": true},
  {"player": "Bryan Mbeumo", "club": "Manchester United", "code": "MUN", "inDictionary": true},
  {"player": "Matheus Cunha", "club": "Manchester United", "code": "MUN", "inDictionary": true},
  {"player": "Morgan Gibbs-White", "club": "Nottingham Forest", "code": "NFO", "inDictionary": true},
]
// These existing long-code aliases remain outside FanVote. Neither is in R1-c.
const exclusions = [
  { club: 'Burnley', code: 'BURN', reason: 'Canonical legacy alias exceeds three letters', whitelistRows: 0 },
  { club: 'Leeds United', code: 'LEEDS', reason: 'Canonical legacy alias exceeds three letters', whitelistRows: 0 },
]

test('NFO resolves Nottingham Forest with the canonical red badge, including lowercase lookup', () => {
  assert.deepEqual(findEPLClub('NFO'), { code: 'NFO', name: 'Nottingham Forest', badge: '🔴' })
  assert.equal(findEPLClub('nfo'), findEPLClub('NFO'))
  assert.equal(EPL_TEAMS.find(team => team.name === 'Nottingham Forest').code, 'NFO')
})
test('unknown club codes still return undefined', () => {
  for (const code of ['ZZZ', '', 'NOTTINGHAM', 'NFOO']) assert.equal(findEPLClub(code), undefined)
})
test('all dictionary codes satisfy the unchanged FanVote contract and are unique', () => {
  for (const club of EPL_CLUBS) assert.match(club.code, /^[A-Za-z]{3}$/)
  assert.equal(new Set(EPL_CLUBS.map(club => club.code)).size, EPL_CLUBS.length)
})
test('Forest is appended after FUL without changing any existing carousel ordering', () => {
  assert.deepEqual(EPL_CLUBS.map(club => club.code),
    ['ARS', 'CHE', 'LIV', 'MCI', 'MUN', 'TOT', 'NEW', 'AVL', 'BHA', 'WHU', 'EVE', 'FUL', 'NFO'])
})
test('all 26 R1-c rows resolve to the fixture/team club identity with no exclusions', () => {
  assert.equal(coverage.length, 26)
  assert.equal(new Set(coverage.map(row => row.player)).size, 26)
  assert.equal(new Set(coverage.map(row => row.club)).size, 6)
  for (const row of coverage) {
    assert.equal(EPL_TEAMS.find(team => team.name === row.club)?.code, row.code, row.player)
    assert.equal(Boolean(findEPLClub(row.code)), row.inDictionary, row.player)
    assert.equal(findEPLClub(row.code)?.name, row.club, row.player)
  }
  assert.equal(coverage.filter(row => !row.inDictionary).length, 0)
})
test('BURN and LEEDS remain explicitly excluded; neither is a missing whitelist row', () => {
  for (const row of exclusions) {
    assert.doesNotMatch(row.code, /^[A-Za-z]{3}$/)
    assert.equal(findEPLClub(row.code), undefined)
    assert.equal(coverage.filter(candidate => candidate.club === row.club).length, row.whitelistRows)
    assert.ok(row.reason)
  }
})
if (process.env.EPL_COVERAGE_EVIDENCE === '1') {
  console.log('| Player | Whitelist club | Code | In dictionary after change? |')
  console.log('|---|---|---|---|')
  for (const row of coverage) console.log(`| ${row.player} | ${row.club} | ${row.code} | ${findEPLClub(row.code)?.name === row.club ? 'Yes' : 'No'} |`)
}
