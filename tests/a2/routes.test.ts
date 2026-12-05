import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { NextRequest } from 'next/server'

test('Real routes: transaction rollback, replacement ballot, report expiry, complete/partial/quota and pinned detail', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'a2-integration-')),
    file = join(dir, 'fixture.db')
  writeFileSync(file, '')
  process.env.DATABASE_URL = 'file:' + file
  execFileSync('node_modules/.bin/prisma', ['db', 'push', '--skip-generate'], {
    stdio: 'pipe',
  })
  const { db } = await import('../../src/lib/db')
  const { ingestSagaPosts } =
    await import('../../src/lib/transfer-pulse/ingest')
  const { GET: detail } = await import('../../src/app/api/transfers/[id]/route')
  const { POST: vote } =
    await import('../../src/app/api/transfers/[id]/vote/route')
  const { listSnapshots } =
    await import('../../src/lib/transfer-pulse/snapshot')
  const { shareLines } = await import('../../src/lib/transfer-pulse/metrics')
  const oldToken = process.env.X_BEARER_TOKEN
  const t = Date.UTC(2026, 9, 5, 12)
  mock.timers.enable({ apis: ['Date'], now: t })
  const url = 'https://fixture.invalid/api/transfers/fixture'
  const params = { params: Promise.resolve({ id: 'fixture' }) }
  const read = async () =>
    (await (await detail(new NextRequest(url), params)).json()).saga
  async function cast(sessionId: string, choice: string) {
    return vote(
      new NextRequest(url + '/vote', {
        method: 'POST',
        body: JSON.stringify({ sessionId, vote: choice }),
      }),
      params,
    )
  }
  try {
    await db.transferSaga.create({
      data: {
        id: 'fixture',
        playerName: 'test player',
        toClubCode: 'TST',
        toClubName: 'test club',
        status: 'active',
        buzzVolume: 50,
      },
    })
    assert.equal((await listSnapshots('all', 30)).count, 0)
    process.env.X_BEARER_TOKEN = 'fixture'
    let status = 200
    mock.method(globalThis, 'fetch', async (input: URL) => {
      assert.equal(new URL(input).hostname, 'api.x.com')
      return new Response(JSON.stringify({ meta: { result_count: 0 } }), {
        status,
      })
    })
    assert.ok((await ingestSagaPosts('fixture')).error) // bootstrap gap is recorded
    mock.timers.tick(6 * 60_000)
    assert.equal((await ingestSagaPosts('fixture')).error, undefined)
    const initial = await read()
    assert.deepEqual(
      [
        initial.social.d,
        initial.social.k,
        initial.social.pct,
        initial.voteCounts.total,
      ],
      [0, 0, null, 0],
    )
    const share = shareLines(initial)
    const stamp = new Date()
    const report = {
      id: 'fixture-original',
      url: 'https://fixture.invalid/original',
      name: 'fixture reporter',
      handle: 'fixture',
      reportedAt: stamp.toISOString(),
      outlet: 'fixture desk',
      excerpt: 'fixture claim',
      status: 'active',
    }
    await db.transferReportCheck.create({
      data: {
        sagaId: 'fixture',
        originalId: report.id,
        checkedAt: stamp,
        verified: true,
        evidence: JSON.stringify(report),
      },
    })
    assert.equal((await listSnapshots('active', 1)).count, 1)
    assert.equal((await cast('session-a', 'good')).status, 200)
    const first = await (await cast('session-b', 'bad')).json()
    assert.deepEqual(
      [first.good, first.mixed, first.bad, first.totalVotes, first.score],
      [1, 0, 1, 2, 5],
    )
    const changed = await (await cast('session-b', 'good')).json()
    assert.deepEqual(
      [
        changed.good,
        changed.mixed,
        changed.bad,
        changed.totalVotes,
        changed.score,
      ],
      [2, 0, 0, 2, 10],
    )
    await db.$executeRawUnsafe(
      "CREATE TRIGGER fixture_fail BEFORE UPDATE ON TransferVote BEGIN SELECT RAISE(ABORT,'fixture rollback'); END",
    )
    assert.equal((await cast('session-b', 'mixed')).status, 500)
    assert.equal((await read()).voteCounts.good, 2)
    assert.deepEqual(initial.social, (await read()).social)
    mock.timers.tick(31 * 60_000)
    assert.equal((await read()).social.status, 'Stale')
    status = 429
    await ingestSagaPosts('fixture')
    const paused = await read()
    assert.equal(paused.social.status, 'Quota paused')
    assert.equal(paused.social.lastSuccess, initial.social.lastSuccess)
    assert.deepEqual(shareLines(initial), share)
    const archived = await detail(
      new NextRequest(url + '?snapshot=' + initial.snapshotId),
      params,
    )
    assert.deepEqual((await archived.json()).saga, initial)
    mock.timers.tick(24 * 3600_000)
    assert.equal((await listSnapshots('all', 2)).count, 0)
    await db.$executeRawUnsafe(
      'ALTER TABLE TransferVote RENAME TO UnavailableVoteFixture',
    )
    assert.equal((await read()).voteCounts, null)
  } finally {
    if (oldToken === undefined) delete process.env.X_BEARER_TOKEN
    else process.env.X_BEARER_TOKEN = oldToken
    mock.restoreAll()
    mock.timers.reset()
    await db.$disconnect()
    rmSync(dir, { recursive: true, force: true })
  }
})
