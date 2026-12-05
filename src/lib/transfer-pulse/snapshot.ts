import { createHash } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import {
  ballot,
  reports,
  social,
  VERSION,
  type Check,
  type Outcome,
  type SagaIdentity,
  type Snapshot,
  type Sweep,
} from './metrics'

export function project(
  identity: SagaIdentity,
  last: Sweep | null,
  outcome: Outcome | null,
  checks: Check[],
  votes: ReturnType<typeof ballot>,
  asOf: string,
): Snapshot {
  const at = Date.parse(asOf)
  const data = {
    ...identity,
    version: VERSION,
    asOf,
    social: social(last, outcome, at),
    reports: reports(checks, at),
    voteCounts: votes,
    votesAsOf: votes ? asOf : null,
    fanReadLikelihood: null,
  }
  const snapshotId = createHash('sha256')
    .update(JSON.stringify(data))
    .digest('hex')
  return { ...data, snapshotId }
}
const identitySelect = {
  id: true,
  playerName: true,
  playerNationCode: true,
  fromClubCode: true,
  fromClubName: true,
  toClubCode: true,
  toClubName: true,
  playerPhotoUrl: true,
} as const
export async function readSnapshot(
  tx: Prisma.TransactionClient,
  id: string,
  asOf: string,
) {
  const saga = await tx.transferSaga.findUnique({
    where: { id },
    select: identitySelect,
  })
  if (!saga) return null
  const at = new Date(asOf)
  const where = { sagaId: id, finishedAt: { lte: at } }
  const orderBy = [
    { cutoff: 'desc' as const },
    { finishedAt: 'desc' as const },
    { id: 'desc' as const },
  ]
  const latest = await tx.transferSweep.findFirst({
    where,
    orderBy,
    select: { outcome: true },
  })
  const good = await tx.transferSweep.findFirst({
    where: { ...where, outcome: 'complete' },
    orderBy,
  })
  const last: Sweep | null = good
    ? {
        cutoff: good.cutoff.toISOString(),
        finished: good.finishedAt.toISOString(),
        outcome: 'complete',
        items: JSON.parse(good.manifest).items,
      }
    : null
  const checks = await tx.transferReportCheck.findMany({
    where: { sagaId: id, checkedAt: { lte: at } },
  })
  const votes = await tx.transferVote
    .findMany({
      where: { sagaId: id },
      select: { vote: true, sessionId: true },
      orderBy: { sessionId: 'asc' },
    })
    .catch(() => null)
  const snapshot = project(
    saga,
    last,
    (latest?.outcome as Outcome) ?? null,
    checks.map((c) => ({
      id: c.originalId,
      checkedAt: c.checkedAt.toISOString(),
      report: c.verified ? JSON.parse(c.evidence) : null,
    })),
    ballot(votes),
    asOf,
  )
  const inputManifest = JSON.stringify({
    version: VERSION,
    subject: saga,
    asOf,
    completeSweepId: good?.id ?? null,
    latestOutcome: latest?.outcome ?? null,
    reportChecks: checks.map((c) => c.id).sort(),
    ballots:
      votes?.map((v) => ({
        key: createHash('sha256')
          .update(JSON.stringify([saga.id, v.sessionId]))
          .digest('hex'),
        vote: v.vote,
      })) ?? null,
  })
  await tx.transferMetricSnapshot.upsert({
    where: { id: snapshot.snapshotId },
    update: {},
    create: {
      id: snapshot.snapshotId,
      sagaId: id,
      asOf: at,
      version: VERSION,
      payload: JSON.stringify(snapshot),
      inputManifest,
    },
  })
  return snapshot
}
export async function listSnapshots(status: string, limit: number) {
  return db.$transaction(async (tx) => {
    const at = new Date().toISOString()
    const ids = await tx.transferSaga.findMany({
      where: { checks: { some: { verified: true } } },
      select: { id: true },
      orderBy: { id: 'asc' },
    })
    const verified: Snapshot[] = []
    for (const { id } of ids) {
      const s = await readSnapshot(tx, id, at)
      if (
        s?.reports.length &&
        (status === 'all' || s.reports[0].status === status)
      )
        verified.push(s)
    }
    const rank = (s: Snapshot) =>
      s.social.status === 'Fresh' ? (s.social.d ?? -1) : -1
    verified.sort((a, b) => rank(b) - rank(a) || a.id.localeCompare(b.id))
    return { sagas: verified.slice(0, limit), count: verified.length, asOf: at }
  })
}

/** An archived export keeps its original S/J/V timestamps and verification state. */
export async function loadSnapshot(
  sagaId: string,
  id: string,
): Promise<Snapshot | null> {
  const record = await db.transferMetricSnapshot.findFirst({
    where: { id, sagaId },
  })
  return record ? JSON.parse(record.payload) : null
}
