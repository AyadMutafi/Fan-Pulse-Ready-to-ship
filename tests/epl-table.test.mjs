import test from 'node:test'
import assert from 'node:assert/strict'
import { leagueTable } from '../src/lib/epl-table.ts'

const teams = ['A', 'B', 'C', 'D'].map(code => ({ code, name: code }))
function game(pair, homeScore, awayScore, day = 1, provisional = false) {
  return { homeTeamCode: pair[0], awayTeamCode: pair[1], homeScore, awayScore,
    kickoffAt: new Date(2026, 10, day), provisional }
}

test('table orders by points, goal difference and goals scored, sharing exact ties', () => {
  const table = leagueTable(teams, [game('AB', 2, 1), game('CD', 1, 0)])
  assert.deepEqual(table.rows.map(t => t.code), ['A','C','B','D'])
  const draws = leagueTable(teams, [game('AB', 0, 0), game('CD', 0, 0)])
  assert.ok(draws.rows.every(t => t.rank === 1 && t.points === 1))
})

test('keep only the latest five results in form while counting the full season', () => {
  const table = leagueTable(teams, [game('DA', 0, 1, 6, true), game('AB', 0, 2),
    game('AC', 2, 0, 2), game('AD', 0, 0, 3), game('BA', 2, 1, 4), game('CA', 1, 1, 5)])
  const a = table.rows.find(row => row.code === 'A')
  assert.equal(a.played, 6)
  assert.equal(a.points, 8)
  assert.equal(a.form.join(''), 'WDLDW')
  assert.equal(table.provisional, true)
})

test('missing evidence never produces a 0–0 draw', () => {
  assert.equal(leagueTable(teams, []), null)
  assert.equal(leagueTable(teams, [game('AB', null, null)]), null)
  assert.equal(leagueTable(teams, [game('AZ', 1, 2)]), null)
})

import { EPL_CLUBS, findEPLClub } from '../src/lib/epl-clubs.ts'

test('each 2026/27 club can receive mood votes while older fan cards still resolve', () => {
  const codes = EPL_CLUBS.map(club => club.code)
  assert.deepEqual(codes.slice(0, 6), ['ARS', 'CHE', 'LIV', 'MCI', 'MUN', 'TOT'])
  assert.deepEqual(codes.sort(), 'ARS AVL BHA BOU BRE CHE COV CRY EVE FUL HUL IPS LEE LIV MCI MUN NEW NFO SUN TOT'.split(' '))
  assert.equal(findEPLClub('NFO').name, 'Nottingham Forest')
  assert.equal(findEPLClub('WHU').name, 'West Ham United')
  assert.equal(findEPLClub('ZZZ'), undefined)
})
