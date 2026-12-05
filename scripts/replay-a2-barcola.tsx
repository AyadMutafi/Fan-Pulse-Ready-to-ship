// Rebuild the released projections offline in a private disposable SQLite database.
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { NextRequest } from 'next/server'
import { renderToStaticMarkup } from 'react-dom/server'
import manifest from '../docs/evidence/a2-barcola/manifest.json'
import type { Snapshot } from '../src/lib/transfer-pulse/metrics'
import { shareLines } from '../src/lib/transfer-pulse/metrics'
import { shareImage } from '../src/lib/transfer-pulse/share'
import TransferCollectible from '../src/components/TransferCollectible'
import TransferSagaDetail from '../src/components/TransferSagaDetail'

async function run() {
  const dir = mkdtempSync(join(tmpdir(), 'a2-replay-'))
  const file = join(dir, 'replay.db')
  writeFileSync(file, '')
  process.env.DATABASE_URL = 'file:' + file
  execFileSync('node_modules/.bin/prisma', ['db', 'push', '--skip-generate'], {
    stdio: 'pipe',
  })
  const { db } = await import('../src/lib/db')
  try {
    assert.deepEqual(manifest.reportedVotes, {
      good: 0,
      mixed: 0,
      bad: 0,
      total: 0,
    })
    assert.equal(manifest.completeSweep, null)
    // Recreate only observed identity and legacy fields. No original passes verification.
    await db.transferSaga.create({
      data: {
        ...manifest.subject,
        status: manifest.status,
        buzzVolume: manifest.legacyBuzzExcluded,
      },
    })
    mock.timers.enable({
      apis: ['Date'],
      now: Date.parse(manifest.listObservedAt),
    })
    const { GET: list } = await import('../src/app/api/transfers/route')
    const { GET: detail } = await import('../src/app/api/transfers/[id]/route')
    const listResult = await list(
      new NextRequest('https://replay.invalid' + manifest.listPath),
    )
    const detailResult = await detail(
      new NextRequest('https://replay.invalid' + manifest.detailPath),
      { params: Promise.resolve({ id: manifest.subject.id }) },
    )
    assert.equal(listResult.status, 200)
    assert.equal(detailResult.status, 200)
    const listing = await listResult.json(),
      body = await detailResult.json()
    assert.deepEqual(listing.sagas, [])
    const s: Snapshot = body.saga
    assert.equal(s.social.d, null)
    assert.equal(s.reports.length, 0)
    assert.equal(s.voteCounts?.total, 0)
    const files = {
      'list.json': JSON.stringify(listing, null, 2),
      'detail.json': JSON.stringify(body, null, 2),
      'detail.html': renderToStaticMarkup(
        <TransferSagaDetail saga={s} onClose={() => {}} />,
      ),
      'collectible.html': renderToStaticMarkup(
        <TransferCollectible saga={s} />,
      ),
      'share.svg': shareImage(s),
      'native-share.txt': shareLines(s).join('\n'),
    }
    for (const [name, content] of Object.entries(files)) {
      const path = join('docs/evidence/a2-barcola', name)
      if (process.argv.includes('--write')) writeFileSync(path, content + '\n')
      else assert.equal(readFileSync(path, 'utf8'), content + '\n', name)
    }
    console.log(
      'Verified ' + Object.keys(files).length + ' outputs for ' + s.snapshotId,
    )
  } finally {
    mock.timers.reset()
    await db.$disconnect()
    rmSync(dir, { recursive: true, force: true })
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
