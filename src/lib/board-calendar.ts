type Fixture = { event: number | null; started: boolean; kickoff_time: string | null }

// An upcoming game or postponed fixture cannot advance the ranking calendar.
// Anchor the feed to the app season so a summer rollover cannot relabel old data.
export function startedWeek(fixtures: readonly Fixture[], season: string, now: number) {
  const year = Number(season.slice(0,4))
  const from = Date.UTC(year,6,1), until = Date.UTC(year+1,6,1)
  let week = 0
  for (const game of fixtures) {
    if (game?.started !== true || !game.kickoff_time) continue
    const kickoff = Date.parse(game.kickoff_time)
    const w = game.event
    if (w && Number.isInteger(w) && w > week && w <= 38 &&
        kickoff >= from && kickoff < until && kickoff <= now) week = w
  }
  return week
}

export function boardCalendar(requested:number, completed:number, started:number, recorded:number[]) {
  const lastWeek = Math.max(0, ...[completed,started,...recorded].filter(w=>Number.isInteger(w)&&w>=1&&w<=38))
  return {lastWeek, matchweek:requested || lastWeek}
}
