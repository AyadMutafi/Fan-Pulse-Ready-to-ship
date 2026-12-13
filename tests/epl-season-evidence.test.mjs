import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const load = name => JSON.parse(readFileSync(new URL('../src/lib/' + name, import.meta.url), 'utf8'))
const season = load('epl-match-ratings-mw15.json')
const sample = load('epl-watchlist-mw14.json')

test('season snapshot covers 26 distinct players and matches link to completed fixtures through MW15', () => {
  assert.equal(new Set(season.players.map(p => p.playerId)).size, 26)
  const fixtures = new Map()
  const weeks = new Set()
  for (const player of season.players) {
    const seen = new Set()
    assert.ok(player.source.includes('/players/' + player.playerId + '/'))
    for (const game of player.matches) {
      const id = /^https:\/\/www\.fotmob\.com\/matches\/[^#]+#(\d+)$/.exec(game.url)?.[1]
      assert.ok(id && !seen.has(id))
      seen.add(id)
      assert.ok(game.date <= season.checkedOn && game.date >= '2026-08-01')
      assert.ok(game.minutes > 0 && game.rating > 0 && game.rating <= 10)
      const signature = [game.date, game.week]
      if (fixtures.has(id)) assert.deepEqual(fixtures.get(id), signature)
      fixtures.set(id, signature)
      weeks.add(game.week)
    }
  }
  assert.deepEqual([...weeks].sort((a,b) => a-b), Array.from({length:15}, (_,i) => i+1))
})

test('each archived reaction belongs to a rated player fixture and stays below the weekly threshold', () => {
  const urls = new Set()
  const counts = new Map()
  for (const player of sample) {
    const rated = season.players.find(p => p.name === player.name)
    for (const fixture of player.fixtures) {
      const matched = rated.matches.filter(m => m.date === fixture.date && m.opponent === fixture.opponent.split(' · ')[0])
      assert.equal(matched.length, 1)
      const key = rated.playerId + '/' + matched[0].week
      counts.set(key, (counts.get(key) ?? 0) + fixture.reactions.length)
      for (const reaction of fixture.reactions) {
        assert.ok(!urls.has(reaction.url))
        urls.add(reaction.url)
      }
    }
  }
  assert.equal(urls.size, 78)
  assert.equal(Math.max(...counts.values()), 17)
})
