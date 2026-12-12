import { test, after, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'

const load = createRequire(import.meta.url)
const output = mkdtempSync(join(tmpdir(), 'matchday-'))
after(() => rmSync(output, { recursive: true, force: true }))
execFileSync(process.execPath, [
  load.resolve('typescript/bin/tsc'),
  '--strict',
  '--target',
  'es2022',
  '--module',
  'commonjs',
  '--skipLibCheck',
  '--outDir',
  output,
  'src/lib/matchday.ts',
])
const { upcoming, completed, scoreline, clubVote, castVote } = load(join(output, 'matchday.js'))
const now = Date.parse('2026-12-12T00:00Z')
const original = globalThis.fetch
afterEach(() => {
  globalThis.fetch = original
})

test('next kickoff ignores stale, inferred-live, invalid and completed rows', () => {
  const f = {
    homeTeamName: 'Arsenal',
    awayTeamName: 'Chelsea',
    homeTeamCode: 'ARS',
    awayTeamCode: 'CHE',
    status: 'upcoming',
    kickoffAt: '2026-12-13T12:00Z',
  }
  const later = { ...f, kickoffAt: '2026-12-18T12:00Z' }
  assert.deepEqual(
    upcoming(
      [
        later,
        { ...f, status: 'live' },
        { ...f, status: 'completed' },
        { ...f, kickoffAt: '2026-12-11' },
        { ...f, kickoffAt: 'tbc' },
        f,
      ],
      now,
    ),
    [f, later],
  )
})
test('results exclude archived leagues, upcoming games and future dates', () => {
  const f = {
    homeTeam: { name: 'Arsenal' },
    awayTeam: { name: 'Chelsea' },
    status: 'completed',
    league: 'EPL',
    matchDate: '2026-12-09T12:00Z',
  }
  assert.deepEqual(
    completed(
      [{ ...f, league: 'WC' }, { ...f, status: 'upcoming' }, { ...f, matchDate: '2027-01-01' }, f],
      now,
    ),
    [f],
  )
})
test('a genuine goalless draw differs from an absent or malformed score', () => {
  assert.equal(scoreline(0, 0), '0 – 0')
  for (const score of [null, undefined, NaN, -1, 1.5]) assert.equal(scoreline(score, 0), 'Score pending')
})
test('an average requires votes for this club, including measured zero and neutral', () => {
  for (const score of [0, 50, 100]) {
    const row = { teamCode: 'ARS', count: 2, score }
    assert.equal(clubVote({ votes: [row] }, 'ARS'), row)
    assert.equal(clubVote({ votes: [row] }, 'CHE'), undefined)
    assert.equal(clubVote({ votes: [{ ...row, count: 0 }] }, 'ARS'), undefined)
  }
  assert.equal(clubVote(undefined, 'ARS'), undefined)
})
const vote = { sessionId: 'test', teamCode: 'ARS', score: 75 }
const submit = () => castVote(vote.sessionId, vote.teamCode, vote.score)
test('success requires the server to confirm the same vote', async () => {
  globalThis.fetch = async (url, init) => {
    assert.equal(url, '/api/fan-vote')
    assert.equal(init.method, 'POST')
    assert.deepEqual(JSON.parse(init.body), vote)
    return Response.json({ success: true, vote })
  }
  await submit()
})
test('HTTP errors, wrong responses and network failures cannot acknowledge a vote', async () => {
  for (const status of [403, 429, 503]) {
    globalThis.fetch = async () => Response.json({ success: true, vote }, { status })
    await assert.rejects(submit, status === 429 ? /Too many votes/ : /unconfirmed/)
  }
  for (const body of [
    { success: false, vote },
    { success: true },
    { success: true, vote: { ...vote, score: 50 } },
  ]) {
    globalThis.fetch = async () => Response.json(body)
    await assert.rejects(submit)
  }
  globalThis.fetch = async () => {
    throw new Error('offline')
  }
  await assert.rejects(submit)
})
