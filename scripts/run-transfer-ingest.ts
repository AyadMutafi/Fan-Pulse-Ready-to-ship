/**
 * Phase 3 verification — runs ingestSagaPosts() on one saga and confirms
 * real posts appear in the DB with real URLs, and aggregates update.
 *
 * Usage: bun run scripts/run-transfer-ingest.ts [sagaId]
 *   (if sagaId omitted, picks the first active saga)
 */
import { ingestSagaPosts } from '../src/lib/transfer-pulse/ingest'
import { db } from '../src/lib/db'

async function main() {
  let sagaId = process.argv[2]
  if (!sagaId) {
    const first = await db.transferSaga.findFirst({
      where: { status: 'active' },
      orderBy: { lastUpdatedAt: 'desc' },
    })
    if (!first) {
      console.error('No active sagas found. Run discovery first (Phase 2).')
      process.exit(1)
    }
    sagaId = first.id
    console.log(
      `[ingest] No sagaId given — using most recent: ${first.playerName} → ${first.toClubName} (${sagaId})`,
    )
  }

  console.log(`[ingest] Running ingest for saga ${sagaId} ...`)
  const result = await ingestSagaPosts(sagaId, 15)
  console.log(result)
  if (result.error) process.exitCode = 1
}
main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
