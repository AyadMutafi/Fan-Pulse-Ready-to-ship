import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ts from 'typescript'
import { NextResponse } from 'next/server.js'
import * as crypto from 'node:crypto'
import * as day from '../src/lib/day-one.ts'
import * as ballot from '../src/lib/player-ballot.ts'
import * as social from '../src/lib/social-week.ts'
import * as promotion from '../src/lib/weekly-promotion.ts'
import * as exportsApi from '../src/lib/reviewed-export.ts'
import { summary, pipelineReport, blockedBy } from '../src/lib/pipeline-report.ts'
import { exportWeek } from '../scripts/export-reviewed-week.mjs'

const round = { week: 19, finishes: { 9: '2027-01-03T18:00:00Z' } }
const games = [{ id: 9, event: 19, finished: true, kickoff_time: '2027-01-03T16:00:00Z' }]
const due = day.deadline(round, games)
const edition = () => ({
  matchweek: 19,
  publishedAt: new Date(due).toISOString(),
  players: Array.from({ length: 5 }, (_, i) => ({
    playerId: 'test-' + i,
    name: 'Player ' + i,
    clubCode: 'TST',
    position: 'MF',
    posts: [0, 1].map((j) => ({
      url: 'https://www.reddit.com/r/test/comments/abc/comment/t' + i + j + '/',
      authorKey: 'key' + j,
      stance: j,
      excerpt: j ? 'Player ' + i + ' was great' : undefined,
    })),
  })),
})
function load(path, imports, env = {}) {
  const js = ts.transpileModule(readFileSync(new URL('../src/' + path + '.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const api = {}
  new Function('exports', 'require', 'process', js)(api, (key) => imports[key], { env })
  return api
}
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'week-test-'))
  t.after(() => rmSync(dir, { force: true, recursive: true }))
  return dir
}

test('requires five eligible players, direct links, distinct authors, stance and proof', () => {
  const result = promotion.promote(19, due, edition())
  assert.equal(result.players.length, 5)
  assert.ok(result.players.every((p) => p.posts[0].excerpt))
  assert.equal(promotion.promote(19, due + 1, edition()), null)
  for (const patch of [
    { authorKey: ' key0 ' },
    { stance: null },
    { ambiguous: true },
    { reviewed: false },
    { excerpt: ' ' },
    { url: 'https://www.reddit.com/r/test/comments/abc/' },
    { url: 'https://bsky.app/profile/test/post/a' },
  ]) {
    const input = edition()
    Object.assign(input.players[0].posts[1], patch)
    assert.equal(promotion.promote(19, due, input), null)
  }
  const ambiguous = edition()
  ambiguous.players[1].posts[0].url = ambiguous.players[0].posts[0].url
  assert.equal(promotion.promote(19, due, ambiguous), null)
  assert.equal(promotion.promote(19, due, { reviewOnly: true, leads: [] }), null)
})

test('a Hermes checkpoint without independent reviewed links cannot produce an export', async (t) => {
  const dir = temp(t)
  writeFileSync(
    join(dir, '2026-19.json'),
    JSON.stringify({ season: 2026, week: 19, reviewOnly: true, originals: [] }),
  )
  writeFileSync(join(dir, 'reviewed-history-x.json'), '[]')
  assert.equal(await exportWeek(19, dir, dir, () => assert.fail('no reads')), false)
})

test('runtime export needs matching finishes and locks once without social access, curated wins', async (t) => {
  t.mock.method(Date, 'now', () => due)
  const dir = temp(t)
  const file = join(dir, '2026-27-19.json')
  writeFileSync(file, JSON.stringify({ round, edition: edition(), reviewOnly: true }))
  assert.equal(await exportsApi.reviewedExport(round, due, dir), null)
  writeFileSync(file, JSON.stringify({ round, edition: edition() }))
  assert.equal(
    await exportsApi.reviewedExport({ ...round, finishes: { 8: round.finishes[9] } }, due, dir),
    null,
  )
  for (const manual of [false, true]) {
    const sqlite = new DatabaseSync(':memory:')
    t.after(() => sqlite.close())
    const db = {
      $executeRaw: async (q, ...v) => sqlite.prepare(q.join('?')).run(...v).changes,
      $queryRaw: async (q, ...v) => sqlite.prepare(q.join('?')).all(...v),
    }
    const env = { EPL_REVIEWED_ROUNDS: JSON.stringify([round]), FP_REVIEWED_DIR: dir }
    if (manual) Object.assign(env, { X_BEARER_TOKEN: 'test', FANPULSE_X_MONTHLY_POSTS: '10' })
    const imports = {
      './day-one.ts': day,
      './player-ballot.ts': ballot,
      './vote-store': { voteDb: () => db },
      './social-week.ts': social,
      './published-fan-weeks.ts': { publishedFanWeeks: manual ? [edition()] : [] },
      './reviewed-export.ts': {
        reviewedExport: (r, d) =>
          manual ? assert.fail('manual wins') : exportsApi.reviewedExport(r, d, dir),
      },
      './fpl-api': { fetchFixtures: async () => games },
    }
    const api = load('lib/week-lock', imports, env)
    await Promise.all([api.runLocks(), api.runLocks()])
    const frozen = await api.readLock(19)
    assert.equal(frozen.source, manual ? 'curated' : 'reviewed')
    assert.equal(frozen.pool.length, 5)
    assert.equal(frozen.due, due)
    const reader = load(
      'lib/pipeline-read',
      {
        './vote-store': imports['./vote-store'],
        './player-ballot': ballot,
        './pipeline-report': { summary, pipelineReport },
        './week-lock': api,
        './fpl-api': { ...imports['./fpl-api'], cachedFixtures: () => games },
      },
      env,
    )
    assert.equal((await reader.healthSummary()).latestPublishedFanWeek, 19)
    const status = (await reader.adminPipeline()).weeks[0]
    assert.equal(status.blockedBy, 'LOCKED')
    assert.equal(status.promotedPlayers, manual ? 0 : 5)
    assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM WeeklyLock').get().n, 1)
  }
})

test('blockedBy precedence and summary distinguish published from locked', () => {
  const base = { due: true, timed: true }
  for (const [patch, code] of [
    [{}, 'NOT_AUTOMATED'],
    [{ reviewConfigured: true }, 'NO_CURATED_EDITION'],
    [{ automated: true }, 'NO_EVIDENCE'],
    [{ evidence: true }, 'EVIDENCE_BELOW_BAR'],
    [{ timed: false }, 'NO_TOKEN'],
    [{ due: false }, 'NOT_DUE'],
    [{ curated: true }, 'PUBLISHED'],
    [{ lock: true, curated: true }, 'LOCKED'],
  ])
    assert.equal(blockedBy({ ...base, ...patch }), code)
  assert.deepEqual(summary([], [], games, due), {
    latestPublishedFanWeek: 16,
    latestLockedWeek: null,
    newestFinishedWeek: 19,
    staleWeeks: [17, 18, 19],
  })
  assert.deepEqual(summary([{ week: 19, players: 5 }], [], games, due).staleWeeks, [])
})

test('admin status checks real guard before reads and returns six safe rows', async () => {
  const env = { ADMIN_PASSWORD: 'test-only', SPORTMONKS_API_TOKEN: 'never-return' }
  const auth = load('lib/admin-auth', { 'next/server': { NextResponse }, 'node:crypto': crypto }, env)
  let reads = 0
  const route = load('app/api/admin/pipeline-status/route', {
    '@/lib/admin-auth': auth,
    '@/lib/pipeline-read': {
      adminPipeline: async () => {
        reads++
        return pipelineReport([{ week: 19, due, players: 5, source: 'reviewed' }], [round], games, env, due)
      },
    },
  })
  const url = 'https://test.invalid/api/admin/pipeline-status'
  assert.equal((await route.GET(new Request(url))).status, 401)
  assert.equal(reads, 0)
  const res = await route.GET(new Request(url, { headers: { 'x-admin-password': 'test-only' } }))
  assert.equal(res.status, 200)
  assert.match(res.headers.get('cache-control'), /no-store/)
  const body = await res.json()
  assert.equal(body.weeks.length, 6)
  assert.ok(Object.values(body.gates).every((v) => typeof v === 'boolean'))
  assert.doesNotMatch(JSON.stringify(body), /never-return|test-only|authorKey|excerpt/)
  assert.equal(body.weeks[0].promotedPlayers, 5)
  assert.equal(body.weeks[0].blockedBy, 'LOCKED')
  assert.equal(body.weeks[0].deadline, new Date(due).toISOString())
  assert.equal(body.weeks[1].originals, 119)
  assert.equal(body.weeks[2].anchors, 82)
})

// Entirely synthetic provider doubles. Nothing leaves the temp directory.
test('reviewed worker rechecks original X posts, participant minutes and the exclusive deadline', async (t) => {
  t.mock.method(Date, 'now', () => due)
  const dir = temp(t)
  const names = ['SampleAlpha', 'SampleBeta', 'SampleGamma', 'SampleDelta', 'SampleEta']
  const elements = names.map((name, id) => ({
    id: id + 1,
    team: 1,
    first_name: 'Test',
    second_name: name,
    web_name: name,
    element_type: 3,
  }))
  const teams = [
    { id: 1, name: 'TestHome', short_name: 'TST' },
    { id: 2, name: 'TestAway', short_name: 'TSA' },
  ]
  const game = { ...games[0], team_h: 1, team_a: 2, team_h_score: 0, team_a_score: 0 }
  const reviews = names.flatMap((name, i) =>
    [0, 1].map((j) => {
      const time = Date.parse(game.kickoff_time) + 10000 + i * 2 + j
      const id = (BigInt(time) - 1288834974657n) << 22n
      return {
        week: 19,
        fixture: 9,
        role: 'supporter',
        playerId: 'fpl-' + (i + 1),
        date: '2027-01-03',
        label: 'positive',
        excerpt: name + (j ? ' great' : ' brilliant'),
        url: 'https://x.com/test' + i + j + '/status/' + id,
      }
    }),
  )
  writeFileSync(
    join(dir, '2026-19.json'),
    JSON.stringify({
      season: 2026,
      week: 19,
      reviewOnly: true,
      originals: reviews.map(({ fixture, url }) => ({ fixture, url })),
    }),
  )
  writeFileSync(join(dir, 'reviewed-history-x.json'), JSON.stringify(reviews))
  const provider = async (url) => {
    if (url.endsWith('/bootstrap-static/'))
      return { teams, elements, events: [{ id: 1, deadline_time: '2026-08-01' }] }
    if (url.endsWith('/fixtures/')) return [game]
    if (url.includes('scoreboard?')) return { events: [{ id: '123' }] }
    if (url.includes('summary?'))
      return {
        header: {
          id: '123',
          league: { slug: 'eng.1' },
          competitions: [
            {
              date: game.kickoff_time,
              status: { type: { name: 'STATUS_FULL_TIME', completed: true } },
              competitors: teams.map((t, i) => ({
                team: { displayName: t.name },
                homeAway: i ? 'away' : 'home',
                score: '0',
              })),
            },
          ],
        },
        wallclockAvailable: true,
        keyEvents: [
          { period: { number: 2 }, type: { type: 'end-regular-time' }, wallclock: round.finishes[9] },
        ],
      }
    if (url.endsWith('/live/'))
      return {
        elements: elements.map(({ id }) => ({
          id,
          explain: [{ fixture: 9, stats: [{ identifier: 'minutes', value: 90 }] }],
        })),
      }
    const row = reviews.find((r) => r.url === new URL(url).searchParams.get('url'))
    return {
      provider_name: 'X',
      url: row.url,
      author_url: row.url.split('/status/')[0],
      html: '<p>' + row.excerpt + '</p>',
    }
  }
  assert.equal(await exportWeek(19, dir, dir, provider, due - 1), false)
  assert.equal(await exportWeek(19, dir, dir, provider, due), true)
  assert.equal((await exportsApi.reviewedExport(round, due, dir)).players.length, 5)
})
