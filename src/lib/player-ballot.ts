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

export type SquadRow = { id: number; name: string; club: string; minutes: number; team: number }

// Single implementation of the ballot roster predicate: a player is rateable
// only when the authoritative feed gives them minutes in THIS fixture and
// their club is one of the two sides of THIS fixture. Cross-fixture explain
// rows, foreign clubs and unresolved team codes can never leak in.
export function fixtureSquad(
  elements: unknown,
  teams: Map<number, { code: string }>,
  minutes: Map<number, number>,
  homeId: number,
  awayId: number,
): SquadRow[] {
  if (!Array.isArray(elements) || !Number.isInteger(homeId) || !Number.isInteger(awayId) || homeId === awayId)
    return []
  const sides = [homeId, awayId]
  const squad: SquadRow[] = []
  for (const element of elements) {
    const p = element as { id?: number; team?: number; first_name?: string; second_name?: string; web_name?: string }
    if (!Number.isSafeInteger(p?.id) || !Number.isSafeInteger(p?.team) || !sides.includes(p.team as number)) continue
    const played = minutes.get(p.id as number)
    const club = teams.get(p.team as number)?.code
    const name = [p.first_name, p.second_name]
      .map(part => (typeof part === 'string' ? part : ''))
      .join(' ')
      .trim() || (typeof p.web_name === 'string' ? p.web_name.trim() : '')
    if (!played || !club || !name) continue
    squad.push({ id: p.id as number, name, club, minutes: played, team: p.team as number })
  }
  return squad
}
