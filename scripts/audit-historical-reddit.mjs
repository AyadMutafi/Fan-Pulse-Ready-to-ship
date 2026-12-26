// Read-only research inventory. No writes to the weekly pipeline or the database.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => JSON.parse(readFileSync(path, 'utf8'))
const archive = read(new URL('../src/lib/epl-match-ratings-mw15.json', import.meta.url))
const review = read(new URL('../docs/research/mw1-15-reddit.json', import.meta.url))
assert.equal(review.season, archive.season)
assert.equal(review.status, 'research-only')
assert.equal(review.cutoffVerified, false)

// Optional approved Reddit /api/info Listing export. Never log authors or bodies.
const listing = process.argv[2] ? read(process.argv[2]) : null
const metadata = new Map()
if (listing) {
  assert.equal(listing.kind, 'Listing')
  for (const { kind, data } of listing.data.children) {
    if (kind !== 't1') continue
    assert(!metadata.has(data.id), 'Duplicate metadata ID')
    metadata.set(data.id, data)
  }
}
const weeks = Array.from({ length: 15 }, (_, i) => ({
  week: i + 1, appearances: 0, players: new Set(), comments: 0, utcMatched: 0,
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
  const [, sub, thread, id] = link
  assert(!seen.has(id), 'Duplicate comment ' + id)
  assert(fragment.trim() && fragment.split(/\s+/).length <= 10)
  seen.add(id)
  ids.add(playerId)
  const bucket = weeks[week - 1]
  bucket.players.add(playerId)
  bucket.comments++
  const post = metadata.get(id)
  if (post) {
    assert.equal(post.link_id, 't3_' + thread)
    assert.equal(post.subreddit.toLowerCase(), sub.toLowerCase())
    assert.equal(post.edited, false, 'Review edits separately')
    assert(post.body.includes(fragment), 'Changed or unavailable text for ' + id)
    assert(Number.isSafeInteger(post.created_utc) && post.created_utc > 0)
    bucket.utcMatched++
    console.log(id, new Date(post.created_utc * 1000).toISOString())
  }
}
console.table(weeks.map(({ players, ...week }) => ({ ...week, covered: players.size })))
console.log({
  comments: seen.size, players: ids.size,
  covered: weeks.reduce((n, w) => n + w.players.size, 0),
  appearances: weeks.reduce((n, w) => n + w.appearances, 0),
  missingMetadata: [...seen].filter(id => !metadata.has(id)).map(id => 't1_' + id),
  cutoffVerified: false,
})
