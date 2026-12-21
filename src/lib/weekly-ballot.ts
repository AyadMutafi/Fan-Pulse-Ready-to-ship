import type { Ballot } from './player-ballot.ts'

export type WeeklyTarget = { club: string; name: string; week: number }

// Never infer a player from a surname, club alone, or a different gameweek.
export function weeklyPlayer(ballot: Ballot & { week: number }, target: WeeklyTarget) {
  if (ballot.week !== target.week || !target.name.trim() || !target.club.trim()) return
  const matches = ballot.players.filter(row =>
    row.club === target.club && row.name.trim() === target.name.trim())
  if (matches.length === 1 && matches[0].minutes > 0) return matches[0]
}
