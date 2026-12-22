import { playerMoods } from './fan-rating.ts'

export const ballotSeason = '2026-27'
export const windowMs = 7 * 86400000
// Stored ballot labels remain readable without rewriting historical votes.
const previousChoices = ['Thrilled','Pleased','Balanced','Concerned','Frustrated'] as const
export type Choice = typeof playerMoods[number]['label'] | typeof previousChoices[number]
export type BallotRow = { id: number; name: string; club: string; minutes: number; mine: Choice | null }
export type Ballot = { provisional?: boolean; fixture: number; closesAt: string | null; open: boolean; players: BallotRow[] }

export function isChoice(value: unknown): value is Choice {
  return playerMoods.some(m => m.label === value) || previousChoices.some(label => label === value)
}

// Only fixture-specific minutes qualify. Gameweek totals can include two matches.
export function appearanceMinutes(data: unknown, fixture: number) {
  const minutes = new Map<number, number>()
  if (!Array.isArray(data)) return minutes
  for (const row of data) {
    if (!Number.isSafeInteger(row?.id) || !Array.isArray(row.explain)) continue
    const matches = row.explain.filter((e: { fixture?: number }) => e?.fixture === fixture)
    if (matches.length !== 1 || !Array.isArray(matches[0]?.stats)) continue
    const stats = matches[0].stats.filter((s: { identifier?: string }) => s?.identifier === 'minutes')
    const value = stats[0]?.value
    if (stats.length === 1 && Number.isInteger(value) && value > 0 && value <= 130) minutes.set(row.id, value)
  }
  return minutes
}
