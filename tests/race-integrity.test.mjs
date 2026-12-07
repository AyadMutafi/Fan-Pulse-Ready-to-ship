import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const loadCompiled = createRequire(import.meta.url)
const __dirname = dirname(fileURLToPath(import.meta.url))
const output = mkdtempSync(join(tmpdir(), 'race-integrity-'))
// Strictly type-check production modules before exercising emitted JavaScript.
execFileSync(process.execPath, [loadCompiled.resolve('typescript/bin/tsc'), '--strict', '--target', 'es2022',
  '--module', 'commonjs', '--skipLibCheck', '--outDir', output,
  'src/lib/race-integrity.ts', 'src/lib/forecast.ts'], { cwd: join(__dirname, '..'), stdio: 'pipe' })
const { cosineSimilarity, filterRacePosts, assessRaceVelocity } = loadCompiled(join(output, 'race-integrity.js'))
after(() => rmSync(output, { recursive: true, force: true }))
const options = { embeddingModel: 'fixture-model-v1', embeddingDimensions: 8 }
const post = (id, patch = {}) => ({ source: 'x', postId: String(id), authorPlatform: 'x', authorId: `author-${id}`, playerId: 'player-a',
  fixtureId: 'fixture-a', weekStart: '2026-12-07T00:00:00.000Z', postedAt: `2026-12-07T01:00:0${id % 10}.000Z`,
  signal: 'PERFORMANCE_OPINION', ...patch })
const embedding = (p, dimension = Number(p.postId) % 8, patch = {}) => ({ source: p.source, postId: p.postId,
  model: options.embeddingModel, vector: JSON.stringify(Array.from({ length: 8 }, (_, i) => Number(i === dimension))), ...patch })
const run = (posts, vectors = posts.map(p => embedding(p))) => filterRacePosts(posts, vectors, options)

test('empty evidence stays unavailable, with no score or points', () => {
  const result = run([])
  assert.equal(result.status, 'AWAITING_EVIDENCE')
  assert.deepEqual(result.retained, [])
  assert.ok(!('points' in result) && !('score' in result))
})
test('single post survives filtering but is not a publication decision', () => {
  const result = run([post(1)])
  assert.equal(result.status, 'FILTERED')
  assert.equal(result.retained.length, 1)
})
test('duplicate-heavy sample contributes one representative and requires review', () => {
  const posts = Array.from({ length: 100 }, (_, i) => post(i))
  const result = run(posts, posts.map(p => embedding(p, 0)))
  assert.equal(result.retained.length, 1)
  assert.equal(result.excluded.length, 99)
  assert.equal(result.status, 'REVIEW_REQUIRED')
  assert.ok(result.excluded.every(e => e.reason === 'NEAR_DUPLICATE' && e.similarity >= 0.95))
})
test('exact IDs collapse without counting twice', () => {
  const p = post(1)
  const result = run([p, { ...p }], [embedding(p)])
  assert.equal(result.retained.length, 1)
  assert.equal(result.excluded[0].reason, 'EXACT_DUPLICATE')
})
test('conflicting copies of one identity fail closed, independent of input order', () => {
  const p = post(1), altered = { ...p, signal: 'AWARD_CAMPAIGN' }
  for (const posts of [[p, altered], [altered, p]]) {
    const result = run(posts, [embedding(p)])
    assert.equal(result.retained.length, 0)
    assert.equal(result.incomplete, true)
  }
})
test('cap exceeded: first three independent posts per platform-author/player/week', () => {
  const posts = [1, 2, 3, 4].map(i => post(i, { authorId: 'one-author' }))
  const result = run(posts.reverse())
  assert.deepEqual(result.retained.map(p => p.postId), ['1', '2', '3'])
  assert.equal(result.excluded[0].reason, 'AUTHOR_CAP')
  const other = post(5, { authorId: 'one-author', playerId: 'player-b' })
  const nextWeek = post(6, { authorId: 'one-author', weekStart: '2026-12-14T00:00:00.000Z', postedAt: '2026-12-14T01:00:00Z' })
  assert.equal(run([...posts, other, nextWeek]).retained.length, 5)
})
test('same source post can carry separate target decisions', () => {
  const p = post(1), other = { ...p, playerId: 'player-b' }
  assert.equal(run([p, other], [embedding(p)]).retained.length, 2)
})
test('platform-scoped author IDs do not merge people across platforms', () => {
  const posts = [1, 2, 3, 4].map(i => post(i, { source: i === 4 ? 'reddit' : 'x', authorPlatform: i === 4 ? 'reddit' : 'x', authorId: 'same-id' }))
  assert.equal(run(posts).retained.length, 4)
})
test('one platform author cannot evade cap across embedding storage sources', () => {
  const posts = [1, 2, 3, 4].map(i => post(i, { source: i === 4 ? 'curated' : 'feed', authorId: 'same-author' }))
  const result = run(posts)
  assert.equal(result.retained.length, 3)
  assert.equal(result.excluded[0].reason, 'AUTHOR_CAP')
})
test('campaign, off-topic and noise cannot consume cap or become performance evidence', () => {
  const posts = [post(1, { signal: 'AWARD_CAMPAIGN' }), post(2, { signal: 'OFF_TOPIC' }), post(3, { signal: 'NOISE' }), post(4)]
  const result = run(posts)
  assert.deepEqual(result.retained.map(p => p.postId), ['4'])
  assert.ok(result.excluded.every(e => e.reason === 'NON_PERFORMANCE'))
})
test('missing author or classifier outcome is not independent evidence', () => {
  for (const patch of [{ authorId: null }, { signal: null }, { postedAt: 'invalid' }, { weekStart: '2026-12-08T00:00:00.000Z' }]) {
    const result = run([post(1, patch)])
    assert.equal(result.retained.length, 0)
    assert.equal(result.incomplete, true)
  }
})
test('missing, incompatible, malformed, zero and duplicate embeddings withhold evidence', () => {
  const p = post(1)
  for (const vectors of [[], [embedding(p, 1, { model: 'other' })], [embedding(p, 1, { vector: 'oops' })],
    [embedding(p, 1, { vector: '[0,0,0,0,0,0,0,0]' })], [embedding(p, 1, { vector: '[1,2]' })],
    [embedding(p), embedding(p)]]) {
    assert.equal(run([p], vectors).incomplete, true)
    assert.equal(run([p], vectors).retained.length, 0)
  }
})
test('filter is replay-stable and does not mutate inputs', () => {
  const posts = [post(3), post(1), post(2)]
  const before = JSON.stringify(posts)
  assert.deepEqual(run(posts), run([...posts].reverse()))
  assert.equal(JSON.stringify(posts), before)
})
test('near-copy comparison uses representatives, not transitive chaining', () => {
  const posts = [post(1), post(2), post(3)]
  const vectors = [0, 0.25, 0.5].map((angle, i) => embedding(posts[i], 0, {
    vector: JSON.stringify([Math.cos(angle), Math.sin(angle), 0, 0, 0, 0, 0, 0]),
  }))
  assert.deepEqual(run(posts, vectors).retained.map(p => p.postId), ['1', '3'])
})
test('cosine rejects invalid vectors and handles extreme magnitudes', () => {
  assert.equal(cosineSimilarity([0, 0], [1, 0]), null)
  assert.equal(cosineSimilarity([NaN], [1]), null)
  assert.equal(cosineSimilarity([1], [1, 2]), null)
  assert.ok(Math.abs(cosineSimilarity([1e300, 1e300], [1e-300, 1e-300]) - 1) < 1e-12)
  assert.equal(cosineSimilarity([1, 0], [-1, 0]), -1)
})
const hour = 3600000, start = Date.parse('2026-12-07T00:00:00Z')
const snapshot = (i, count, patch = {}) => ({ scope: 'player:a', takenAt: new Date(start + (i + 1) * hour).toISOString(),
  windowStart: new Date(start + i * hour).toISOString(), windowEnd: new Date(start + (i + 1) * hour).toISOString(),
  postCount: count, coverageComplete: true, sourceRosterVersion: 'roster-v1',
  countDefinition: 'independent-performance-posts-per-hour-v1', ...patch })
const history = Array.from({ length: 16 }, (_, i) => snapshot(i, 10 + (i % 3)))
test('empty/single snapshot histories never manufacture a baseline', () => {
  assert.equal(assessRaceVelocity([], null).status, 'BASELINE_UNAVAILABLE')
  assert.equal(assessRaceVelocity(history.slice(0, 1), history[1]).expected, null)
})
test('velocity spike flags review against prior-only Holt; never awards points', () => {
  const result = assessRaceVelocity(history, snapshot(16, 100))
  assert.equal(result.status, 'REVIEW_REQUIRED')
  assert.ok(result.expected < 20)
  assert.ok(result.deltaZ > 2)
  assert.ok(!('points' in result))
})
test('ordinary counts and drops do not become upward-spike flags', () => {
  assert.equal(assessRaceVelocity(history, snapshot(16, 11)).status, 'NO_SPIKE')
  assert.equal(assessRaceVelocity(history, snapshot(16, 0)).status, 'NO_SPIKE')
})
test('outages, gaps, overlaps, mixed scope, unknown counts and cumulative semantics reject baseline', () => {
  for (const patch of [{ coverageComplete: false }, { postCount: null }, { postCount: -1 }, { postCount: NaN },
    { scope: 'player:b' }, { sourceRosterVersion: 'other' }, { countDefinition: 'cumulative' }, { takenAt: 'bad' }]) {
    const rows = history.map((row, i) => i === 5 ? { ...row, ...patch } : row)
    assert.equal(assessRaceVelocity(rows, snapshot(16, 100)).status, 'BASELINE_UNAVAILABLE')
  }
  assert.equal(assessRaceVelocity([...history, history[0]], snapshot(16, 100)).status, 'BASELINE_UNAVAILABLE')
  assert.equal(assessRaceVelocity(history, snapshot(17, 100)).status, 'BASELINE_UNAVAILABLE')
})
test('constant baseline remains unavailable; observed empty is not missing', () => {
  assert.equal(assessRaceVelocity(history.map(row => ({ ...row, postCount: 10 })), snapshot(16, 100)).status, 'BASELINE_UNAVAILABLE')
  const withZero = history.map((row, i) => i === 3 ? { ...row, postCount: 0 } : row)
  assert.notEqual(assessRaceVelocity(withZero, snapshot(16, 11)).status, 'BASELINE_UNAVAILABLE')
})
test('invalid configuration fails loudly instead of disabling controls', () => {
  assert.throws(() => filterRacePosts([], [], { ...options, authorWeeklyCap: 0 }), RangeError)
  assert.throws(() => filterRacePosts([], [], { ...options, cosineThreshold: NaN }), RangeError)
  assert.throws(() => assessRaceVelocity(history, snapshot(16, 100), { minExcessPosts: 0 }), RangeError)
})
