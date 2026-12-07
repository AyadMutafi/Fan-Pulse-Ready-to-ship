import { expect, test } from 'bun:test'
import type { PrismaClient } from '@prisma/client'
import { recomputePlayer } from '../src/lib/ballon-dor-admin/recompute'
import { activeEditionYear, activeEditorialPriority } from '../src/lib/ballon-dor-publication'

function mockDb(sources: Array<Record<string, unknown>>) {
  const updates: unknown[] = []
  const db = {
    ballonDorContender: {
      findUnique: async () => ({ name: 'Fixture Player', ballonDorScore: 72, trend: 'stable', reason: 'old', verifiedMatchFact: 'old' }),
      update: async (value: unknown) => { updates.push(value) },
    },
    ballonDorSource: { findMany: async () => sources },
  } as unknown as PrismaClient
  return { db, updates }
}
test('no usable evidence does not recompute or publish a neutral score', async () => {
  const { db, updates } = mockDb([])
  expect(await recomputePlayer(db, 'Fixture Player')).toBeNull()
  expect(updates).toHaveLength(0)
})
test('failed extraction cannot become evidence', async () => {
  const { db, updates } = mockDb([{ sourceType: 'social', componentScore: 50, content: 'text', extractedData: '{}', analysisError: null }])
  expect(await recomputePlayer(db, 'Fixture Player')).toBeNull()
  expect(updates).toHaveLength(0)
})
test('only available component is weighted, other components stay unavailable', async () => {
  const { db, updates } = mockDb([{ sourceType: 'social', componentScore: 81, content: 'verified content', extractedData: '{"sample":1}', analysisError: null, postedAt: new Date() }])
  const result = await recomputePlayer(db, 'Fixture Player')
  expect(result?.newScore).toBe(81)
  expect(result?.delta).toBeNull()
  expect(result?.componentScores).toEqual({ stats: null, article: null, social: 81 })
  expect(updates).toHaveLength(1)
})

test('an explicit award edition is required', () => {
  expect(activeEditionYear('')).toBeNull()
  expect(activeEditionYear('2026-27')).toBeNull()
  expect(activeEditionYear('2027')).toBe(2027)
})

test('editorial ordering expires and never substitutes missing evidence', () => {
  const now = new Date('2026-12-07T10:00:00Z')
  expect(activeEditorialPriority(80, 'injury context', new Date('2026-12-07T11:00:00Z'), now)?.score).toBe(80)
  expect(activeEditorialPriority(80, 'injury context', now, now)).toBeNull()
  expect(activeEditorialPriority(80, '', new Date('2026-12-07T11:00:00Z'), now)).toBeNull()
  expect(activeEditorialPriority(null, 'reason', new Date('2026-12-07T11:00:00Z'), now)).toBeNull()
})
