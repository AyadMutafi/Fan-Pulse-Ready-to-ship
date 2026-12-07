// Idempotent, additive migration for persistent SQLite databases. The baked
// first-boot DB already has these fields; existing Render volumes do not.
import { PrismaClient } from '@prisma/client'

async function main() {
  const db = new PrismaClient()
  try {
    await db.$transaction(async tx => {
      const columns = await tx.$queryRawUnsafe("PRAGMA table_info('BallonDorContender')")
      if (!columns.length) throw new Error('BallonDorContender table missing; aborting migration')
      const names = new Set(columns.map(c => c.name))
      if (!names.has('manualBuzzExpiresAt')) await tx.$executeRawUnsafe('ALTER TABLE "BallonDorContender" ADD COLUMN "manualBuzzExpiresAt" DATETIME')
      if (!names.has('editionYear')) await tx.$executeRawUnsafe('ALTER TABLE "BallonDorContender" ADD COLUMN "editionYear" INTEGER')
      await tx.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS "BallonDorContender_editionYear_isActive_idx" ON "BallonDorContender"("editionYear", "isActive")')
      await tx.$executeRawUnsafe('CREATE TABLE IF NOT EXISTS "BallonDorEditorialAudit" ("id" TEXT NOT NULL PRIMARY KEY, "contenderId" TEXT NOT NULL, "actor" TEXT NOT NULL, "action" TEXT NOT NULL, "beforeJson" TEXT, "afterJson" TEXT, "createdAt" DATETIME NOT NULL)')
      await tx.$executeRawUnsafe('CREATE INDEX IF NOT EXISTS "BallonDorEditorialAudit_contenderId_createdAt_idx" ON "BallonDorEditorialAudit"("contenderId", "createdAt")')
    })
    console.log('[migration] Ballon d’Or edition, editorial expiry, and audit schema ready')
  } finally {
    await db.$disconnect()
  }
}

main().catch(err => { console.error('[migration] Failed:', err); process.exitCode = 1 })
