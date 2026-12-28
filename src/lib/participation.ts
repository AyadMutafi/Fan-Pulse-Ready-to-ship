import { signalRating } from './fan-xi.ts'
import type { PoolRow } from './day-one.ts'

export function weeklyChoices(pool: readonly PoolRow[]) {
  return pool
    .filter((p) => signalRating(p) && p.evidenceUrl)
    .map((p) => ({
      id: p.playerId,
      name: p.playerName,
      club: p.teamCode,
      role: p.position,
      volume: p.stats.T,
      positive: p.stats.P,
      negative: p.stats.N,
      source: p.evidenceUrl!,
    }))
    .sort((a, b) => b.volume - a.volume || a.id.localeCompare(b.id))
}
export type PickRow = ReturnType<typeof weeklyChoices>[number]
export const shapes = ['4-3-3', '4-4-2', '3-5-2'] as const
export function slots(shape: (typeof shapes)[number]) {
  const [d, m, f] = shape.split('-').map(Number)
  return ['GK', ...Array(d).fill('DF'), ...Array(m).fill('MF'), ...Array(f).fill('FW')] as string[]
}
export function compareXI(
  shape: (typeof shapes)[number],
  ids: string[],
  pool: PickRow[],
  official: string[],
) {
  const roles = slots(shape)
  if (ids.length !== 11 || new Set(ids).size !== 11) return null
  const players = roles.map((_, i) => pool.find((p) => p.id === ids[i]))
  if (!players.every((p, i) => p && p.role === roles[i])) return null
  const names = players.map((p) => p!.name + ' · ' + p!.club)
  return { names, overlap: names.filter((n) => official.includes(n)).length }
}
export const verdicts = ['yes', 'mixed', 'no'] as const
export function validPoll(kind: unknown, target: unknown, vote: unknown) {
  return (
    verdicts.some((v) => v === vote) &&
    ((kind === 'match' && Number.isSafeInteger(target) && Number(target) > 0) ||
      (kind === 'report' &&
        typeof target === 'string' &&
        target.startsWith('https://') &&
        target.length < 512))
  )
}
