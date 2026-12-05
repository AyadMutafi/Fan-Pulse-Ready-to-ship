import type { PrismaClient } from '@prisma/client'
// Legacy composites cannot be converted into author-balanced weekly evidence.
export async function recomputePlayer(_db: PrismaClient, _playerName: string) {
  return null
}
export async function recomputeAll(_db: PrismaClient): Promise<never[]> {
  return []
}
export async function seedFromHardcoded(_db: PrismaClient, _force = false) {
  throw new Error('Static award scores are excluded under A1')
}
