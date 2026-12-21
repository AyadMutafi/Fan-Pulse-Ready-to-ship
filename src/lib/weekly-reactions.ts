import { isChoice, type Choice } from './player-ballot.ts'

type Group = { fixture: number; player: number; club: string; name: string; mood: string; _count: { _all: number } }
export type CommunityReaction = { mood: Choice; ballots: number; votes: number }

// Respect the public player-ballot summary threshold. Do not pool separate
// fixtures, namesakes or multiple identities into one player's rating.
export function communityReaction(groups: Group[], club: string, name: string): CommunityReaction | undefined {
  const rows = groups.filter(row => row.club === club && row.name.trim() === name.trim())
  if (!rows.length || new Set(rows.map(row => row.fixture)).size !== 1 ||
      new Set(rows.map(row => row.player)).size !== 1 ||
      rows.some(row => !isChoice(row.mood) || !Number.isSafeInteger(row._count._all) || row._count._all <= 0)) return
  const ballots = rows.reduce((sum, row) => sum + row._count._all, 0)
  if (ballots < 20) return
  const majority = rows.find(row => row._count._all > ballots / 2)
  if (majority && isChoice(majority.mood)) return { mood: majority.mood, votes: majority._count._all, ballots }
}
