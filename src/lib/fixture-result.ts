// FPL can keep finished=false after full time while points are provisional.
// Never infer full time from elapsed time, minutes or a score alone.
export function fixtureResult(f: {
  finished: boolean
  finished_provisional?: boolean
  team_h_score: number | null
  team_a_score: number | null
}) {
  const { team_h_score: homeScore, team_a_score: awayScore } = f
  if (homeScore == null || awayScore == null || !Number.isInteger(homeScore) ||
      !Number.isInteger(awayScore) || homeScore < 0 || awayScore < 0) return null
  if (f.finished !== true && f.finished_provisional !== true) return null
  return { homeScore, awayScore, provisional: f.finished !== true }
}
