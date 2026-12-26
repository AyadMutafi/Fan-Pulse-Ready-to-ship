// Read-only research inventory. No writes to the weekly pipeline or the database.
import { check, collect, timingFromFeed, windowFor } from './historical-window.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => JSON.parse(readFileSync(path, 'utf8'))
const archive = read(new URL('../src/lib/epl-match-ratings-mw15.json', import.meta.url))
const review = read(new URL('../docs/research/mw1-15-reddit.json', import.meta.url))
assert.equal(review.season, archive.season)
assert.equal(review.status, 'research-only')
assert.equal(review.cutoffVerified, false)

const weeks = Array.from({ length: 15 }, (_, i) => ({
  week: i + 1, appearances: 0, players: new Set(), comments: 0, utcMatched: 0, inWindow: 0,
}))
for (const player of archive.players)
  for (const match of player.matches)
    if (match.minutes > 0) weeks[match.week - 1].appearances++

const seen = new Set()
const ids = new Set()
for (const row of review.comments) {
  const { week, playerId, player, opponent, fixtureDate, comment, fragment } = row
  assert(Number.isInteger(week) && week >= 1 && week <= 15)
  const person = archive.players.find(p => p.playerId === playerId)
  assert.equal(person?.name, player)
  assert(person.matches.some(m => m.week === week && m.opponent === opponent &&
    m.date === fixtureDate && m.minutes > 0), 'No matching appearance for ' + comment)
  const link = /^https:\/\/www\.reddit\.com\/r\/(\w+)\/comments\/([a-z0-9]+)\/comment\/([a-z0-9]+)\/$/.exec(comment)
  assert(link, 'Expected a direct Reddit comment')
  const [, , , id] = link
  assert(!seen.has(id), 'Duplicate comment ' + id)
  assert(fragment.trim() && fragment.split(/\s+/).length <= 10)
  seen.add(id)
  ids.add(playerId)
  const bucket = weeks[week - 1]
  bucket.players.add(playerId)
  bucket.comments++
}

// Offline by default. Never print or persist raw Reddit bodies or authors.
const [, , source, timingPath] = process.argv
const live = source === '--live'
const listing = live ? await collect([...seen], process.env) : source ? read(source) : null
const timing = timingPath ? read(timingPath) : live ? await timingFromFeed(process.env) : null
const metadata = new Map()
if (source) {
  assert.equal(listing?.kind, 'Listing')
  for (const { kind, data } of listing.data.children) {
    if (kind !== 't1') continue
    assert(!metadata.has(data.id), 'Duplicate metadata ID')
    metadata.set(data.id, data)
  }
}
const results = review.comments.map(row => {
  const id = row.comment.split('/').at(-2)
  const player = archive.players.find(p => p.playerId === row.playerId)
  const result = check(row, metadata.get(id), windowFor(row, player.club, timing))
  const bucket = weeks[row.week - 1]
  if (result.created) bucket.utcMatched++
  if (result.status === 'in-window') bucket.inWindow++
  return { id, week: row.week, ...result }
})
if (source) console.table(results)
console.table(weeks.map(({ players, ...week }) => ({ ...week, covered: players.size })))
console.log({
  comments: seen.size, players: ids.size,
  covered: weeks.reduce((n, w) => n + w.players.size, 0),
  appearances: weeks.reduce((n, w) => n + w.appearances, 0),
  missingMetadata: [...seen].filter(id => !metadata.has(id)).map(id => 't1_' + id),
  inWindow: results.filter(r => r.status === 'in-window').length,
  unresolved: results.filter(r => !r.cutoff).length,
})
