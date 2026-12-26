import type { FanEdition } from './fan-xi.ts'
import type { FPLFixtureRaw, FPLBootstrapElement, FPLBootstrapTeam } from './fpl-api'
import type { Round } from './day-one.ts'

type Game = Pick<FPLFixtureRaw, 'id' | 'team_h' | 'team_a' | 'kickoff_time'> & {
  stats?: {
    identifier: string
    h: { element: number; value: number }[]
    a: { element: number; value: number }[]
  }[]
}
type Team = Pick<FPLBootstrapTeam, 'id' | 'name'>
type Event = {
  league_id: number
  state_id: number
  starting_at_timestamp: number
  participants: { name: string; meta: { location: string } }[]
  periods: { type_id: number; ended: number | null }[]
}
const normalize = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
export function club(name: string) {
  const aliases: Record<string, string> = {
    manutd: 'manchesterunited',
    mancity: 'manchestercity',
    spurs: 'tottenhamhotspur',
    tottenham: 'tottenhamhotspur',
    wolves: 'wolverhamptonwanderers',
    brighton: 'brightonhovealbion',
    brightonandhovealbion: 'brightonhovealbion',
    nottmforest: 'nottinghamforest',
    leeds: 'leedsunited',
    newcastle: 'newcastleunited',
    westham: 'westhamunited',
    bournemouth: 'afcbournemouth',
    coventry: 'coventrycity',
  }
  const s = normalize(name)
  return aliases[s] ?? s
}
export function finish(game: Game, teams: Team[], events: Event[], now: number) {
  const home = teams.find((t) => t.id === game.team_h),
    away = teams.find((t) => t.id === game.team_a)
  if (!home || !away) return null
  const start = Date.parse(game.kickoff_time)
  const matches = events.filter(
    (e) =>
      e.league_id === 8 &&
      e.state_id === 5 &&
      Math.abs(e.starting_at_timestamp * 1000 - start) <= 15 * 60000 &&
      e.participants.some((p) => p.meta.location === 'home' && club(p.name) === club(home.name)) &&
      e.participants.some((p) => p.meta.location === 'away' && club(p.name) === club(away.name)),
  )
  if (matches.length !== 1) return null
  const halves = matches[0].periods.filter((p) => p.type_id === 2)
  const end = halves[0]?.ended
  if (halves.length !== 1 || !end || !Number.isSafeInteger(end) || end * 1000 <= start || end * 1000 > now)
    return null
  return new Date(end * 1000).toISOString()
}
async function json(url: string, headers: Record<string, string> = {}) {
  const response = await fetch(url, {
    headers,
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) throw Error('Weekly input unavailable: ' + response.status)
  return response.json()
}
export async function fetchEnds(games: Game[], teams: Team[], token: string) {
  const finishes: Round['finishes'] = {}
  for (const date of new Set(games.map((g) => g.kickoff_time.slice(0, 10)))) {
    const url =
      'https://api.sportmonks.com/v3/football/fixtures/date/' +
      date +
      '?include=participants;periods&filters=fixtureLeagues:8'
    const events: Event[] = []
    for (let page = 1; page <= 10; page++) {
      const data = await json(url + '&page=' + page, { Authorization: token })
      events.push(...data.data)
      if (!data.pagination?.has_more) break
      if (page === 10) throw Error('Incomplete schedule')
    }
    for (const game of games.filter((g) => g.kickoff_time.startsWith(date))) {
      const ft = finish(game, teams, events, Date.now())
      if (!ft) return null
      finishes[game.id] = ft
    }
  }
  return finishes
}
type Live = {
  id: number
  stats?: { bps?: number }
  explain: { fixture: number; stats: { identifier: string; value: number }[] }[]
}
export const liveUrl = (week: number) => 'https://fantasy.premierleague.com/api/event/' + week + '/live/'
export async function live(week: number): Promise<Live[]> {
  const result = await json(liveUrl(week))
  if (!Array.isArray(result.elements) || !result.elements.length) throw Error('Missing EPL live statistics')
  return result.elements
}
// BPS is official. Its tie-adjusted percentile among participants is FanPulse's scale.
export function performance(
  edition: FanEdition,
  games: Game[],
  elements: FPLBootstrapElement[],
  codes: Map<number, { code: string }>,
  rows: Live[],
) {
  const scores = new Map<number, { bps: number; percent: number; fixture: number }[]>()
  for (const game of games) {
    const table = game.stats?.find((stat) => stat.identifier === 'bps')
    const fixtureScores = new Map([...(table?.h ?? []), ...(table?.a ?? [])].map((r) => [r.element, r.value]))
    const played = rows.flatMap((r) => {
      const stats = r.explain.find((e) => e.fixture === game.id)?.stats
      if (!stats?.some((s) => s.identifier === 'minutes' && s.value > 0)) return []
      // Live totals span the entire gameweek. Never apply them twice in a double.
      const bps =
        fixtureScores.get(r.id) ??
        stats.find((s) => s.identifier === 'bps')?.value ??
        (r.explain.length === 1 ? r.stats?.bps : undefined)
      return typeof bps === 'number' && Number.isFinite(bps) ? [{ id: r.id, bps }] : []
    })
    if (played.length < 2) continue
    for (const p of played) {
      const lower = played.filter((q) => q.bps < p.bps).length
      const ties = played.filter((q) => q.bps === p.bps).length
      const percent = (100 * (lower + (ties - 1) / 2)) / (played.length - 1)
      const history = scores.get(p.id) ?? []
      history.push({ bps: p.bps, percent, fixture: game.id })
      scores.set(p.id, history)
    }
  }
  const ratings: NonNullable<Round['ratings']> = {}
  for (const p of edition.players) {
    const ids = elements.filter(
      (e) =>
        codes.get(e.team)?.code === p.clubCode &&
        [e.first_name + ' ' + e.second_name, e.web_name].some((n) => normalize(n) === normalize(p.name)),
    )
    if (ids.length !== 1) continue
    const matches = scores.get(ids[0].id)
    if (!matches?.length) continue
    ratings[p.playerId] = {
      value: matches.reduce((s, m) => s + m.percent, 0) / (10 * matches.length),
      url: liveUrl(edition.matchweek),
      matches,
    }
  }
  return ratings
}
