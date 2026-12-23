import test from 'node:test'
import assert from 'node:assert/strict'
import { EPL_TEAMS, fplIdToCode, nameToCode, findEPLTeam } from '../src/lib/epl-teams.ts'

// Verified against fantasy.premierleague.com/api/bootstrap-static/ on
// 2026-12-22 (GW16 current, 20 teams). The promoted clubs hold FPL IDs
// 7 Coventry, 11 Hull, 12 Ipswich, 13 Leeds and 20 Sunderland; Man Utd
// moved to 16 and Newcastle to 17 after the 2026 promotion/relegation flip.
test('static club bindings match the verified 2026/27 FPL team IDs', () => {
  const expected = [
    [1, 'ARS'], [2, 'AVL'], [3, 'BOU'], [4, 'BRE'], [5, 'BHA'],
    [6, 'CHE'], [7, 'COV'], [8, 'CRY'], [9, 'EVE'], [10, 'FUL'],
    [11, 'HUL'], [12, 'IPS'], [13, 'LEE'], [14, 'LIV'], [15, 'MCI'],
    [16, 'MUN'], [17, 'NEW'], [18, 'NFO'], [19, 'TOT'], [20, 'SUN'],
  ]
  assert.equal(EPL_TEAMS.length, 20)
  assert.equal(new Set(EPL_TEAMS.map(t => t.fplId)).size, 20)
  assert.equal(new Set(EPL_TEAMS.map(t => t.code)).size, 20)
  for (const [id, code] of expected) {
    assert.equal(fplIdToCode(id), code, 'fplIdToCode(' + id + ')')
    assert.equal(findEPLTeam(code)?.fplId, id, 'findEPLTeam(' + code + ')')
  }
  assert.equal(fplIdToCode(21), null)
  assert.equal(findEPLTeam('XXX'), undefined)
})

test('promoted club names resolve to their codes', () => {
  for (const [name, code] of [
    ['Coventry City', 'COV'], ['Hull City', 'HUL'], ['Ipswich Town', 'IPS'],
    ['Leeds', 'LEE'], ['Sunderland', 'SUN'], ['Man Utd', 'MUN'],
  ]) assert.equal(nameToCode(name), code)
  // "Nott'm Forest" is absent on purpose: resolveTeamCodes falls back to the
  // bootstrap short_name instead of guessing a fuzzy match.
  assert.equal(nameToCode("Nott'm Forest"), null)
  assert.equal(nameToCode('Nottingham Forest'), 'NFO')
})
