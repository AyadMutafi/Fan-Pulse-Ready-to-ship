import assert from 'node:assert/strict'
import test from 'node:test'
import { publishedFanWeeks } from '../src/lib/published-fan-weeks.ts'
import { selectFanXI } from '../src/lib/fan-xi.ts'
import { completeFanXI } from '../src/lib/totw-view.ts'
import { recentReports } from '../src/lib/transfer-pulse/reviewed-reports.ts'
import { isChoice } from '../src/lib/player-ballot.ts'
import { playerMoods } from '../src/lib/fan-rating.ts'

test('both MW16 formations have separate, evidence-backed players', () => {
  const week = publishedFanWeeks.find((w) => w.matchweek === 16)
  const lineups = ['totw', 'flops'].map((type) => selectFanXI(week, type))
  for (const xi of lineups) {
    assert.ok(completeFanXI(xi))
    assert.deepEqual(
      xi.map((row) => row.position),
      'GK DF DF DF DF MF MF MF FW FW FW'.split(' '),
    )
    for (const row of xi) {
      const source = week.players.find((p) => p.name === row.playerName)
      assert.ok(source.posts.some((p) => p.url === row.evidenceUrl && p.excerpt === row.quote))
      assert.equal(new Set(source.posts.map((p) => p.url)).size, row.playerPosts)
    }
  }
  assert.equal(new Set(lineups.flat().map((row) => row.playerName)).size, 22)
})

test('historical votes remain readable alongside the ten new choices', () => {
  for (const { label } of playerMoods) assert.ok(isChoice(label))
  assert.ok(isChoice('Pleased'))
  assert.ok(!isChoice('unknown'))
})

test('reviewed winter reports are recent, distinct and separate from confirmed moves', () => {
  const now = Date.parse('2026-12-21')
  const rows = recentReports('active', now)
  assert.deepEqual(new Set(rows.map((r) => r.tier)), new Set([1, 2]))
  assert.deepEqual(rows, recentReports('all', now))
  assert.equal(new Set(rows.map((r) => r.url)).size, rows.length)
  for (const row of rows)
    assert.equal(new URL(row.url).hostname, row.tier === 1 ? 'www.gianlucadimarzio.com' : 'www.skysports.com')
  for (const status of ['completed', 'debunked']) assert.deepEqual(recentReports(status, now), [])
  assert.ok(recentReports('active', Date.parse('2026-12-15')).every((r) => r.date <= '2026-12-15'))
  assert.ok(!recentReports('active', Date.parse('2027-01-01')).some((r) => r.date === '2026-12-11'))
})
