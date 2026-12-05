import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { PrismaClient } from '@prisma/client'

test('Upgrade preserves legacy rows and excludes their metrics without purging or tagging', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'a2-upgrade-'))
  const schema = join(dir, 'schema.prisma')
  const url = 'file:' + join(dir, 'upgrade.db')
  writeFileSync(join(dir, 'upgrade.db'), '')
  writeFileSync(
    schema,
    execFileSync('git', [
      'show',
      'd4f7a7a952c94a8f295f93330772ef6c1267be8e:prisma/schema.prisma',
    ]),
  )
  execFileSync(
    'node_modules/.bin/prisma',
    ['db', 'push', '--schema', schema, '--skip-generate'],
    {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'pipe',
    },
  )
  process.env.DATABASE_URL = url
  const db = new PrismaClient({ datasources: { db: { url } } })
  try {
    await db.$executeRaw`INSERT INTO TransferSaga (id, playerName, toClubCode, toClubName, buzzVolume, updatedAt)
      VALUES ('migration-fixture', 'Synthetic fixture', 'TST', 'Test club', 50, CURRENT_TIMESTAMP)`
    for (const statement of readFileSync(
      'prisma/a2-metric-integrity.sql',
      'utf8',
    )
      .split(';')
      .filter((s) => s.trim())) {
      await db.$executeRawUnsafe(statement)
    }
    const row = await db.transferSaga.findUniqueOrThrow({
      where: { id: 'migration-fixture' },
    })
    assert.equal(row.buzzVolume, 50)
    assert.equal(row.sweepCompleteAt, null)
    assert.equal(await db.transferSweep.count(), 0)
    const { readSnapshot } =
      await import('../../src/lib/transfer-pulse/snapshot')
    const snapshot = await db.$transaction((tx) =>
      readSnapshot(tx, row.id, '2026-12-03T00:00:00.000Z'),
    )
    assert.equal(snapshot?.social.d, null)
    assert.equal(snapshot?.social.mean, null)
    assert.equal(snapshot?.reports.length, 0)
    assert.equal(snapshot?.voteCounts?.total, 0)
    assert.deepEqual(await db.$queryRawUnsafe('PRAGMA foreign_key_check'), [])
  } finally {
    await db.$disconnect()
    const { db: shared } = await import('../../src/lib/db')
    await shared.$disconnect()
    rmSync(dir, { recursive: true, force: true })
  }
})
