/**
 * EPL Fixtures Fetcher
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * ANTI-HALLUCINATION CONTRACT
 * ─────────────────────────────────────────────────────────────────────────────
 * EPL fixtures come from REAL sources ONLY — never invented.
 *
 *   Primary source: FPL (Fantasy Premier League) public API
 *     - https://fantasy.premierleague.com/api/fixtures/
 *       Returns ALL fixtures for the current FPL season, with `kickoff_time`
 *       (ISO 8601 UTC), `event` (gameweek number), `finished` flag, team IDs,
 *       and (when finished) team_h_score / team_a_score.
 *     - https://fantasy.premierleague.com/api/bootstrap-static/
 *       Returns the team roster (id → name → short_name) for the current
 *       FPL season. This handles promotion/relegation automatically — we
 *       don't hardcode team IDs.
 *
 * Return no fixtures when the structured feed is unavailable.
 *
 * Caching: results are cached in-process for 30 minutes (FIXTURES_TTL_MS).
 * Fixtures don't change minute-to-minute; the cache drastically cuts FPL
 * API calls during traffic spikes.
 *
 * Rate-limiting: the FPL API has no published rate limit, but we add a 6s
 * timeout per call so a hung connection doesn't block the request thread.
 * ─────────────────────────────────────────────────────────────────────────────
 */



/** A single EPL fixture, normalized to our app's shape. */
export interface EPLFixture {
  id: string
  homeTeamCode: string // "ARS"
  homeTeamName: string // "Arsenal"
  homeTeamBadge: string // emoji crest placeholder (FPL has no badge URL in this endpoint)
  awayTeamCode: string
  awayTeamName: string
  awayTeamBadge: string
  kickoffAt: Date
  kickoffLabel: string // "Today 20:00" / "Sat 15:00" / "Sun 16:30"
  competition: string // "Premier League"
  matchweek: number
  venue?: string
  status: 'upcoming' | 'live' | 'completed'
  homeScore?: number
  awayScore?: number
}

const FPL_FIXTURES_URL = 'https://fantasy.premierleague.com/api/fixtures/'
const FPL_BOOTSTRAP_URL = 'https://fantasy.premierleague.com/api/bootstrap-static/'

const FIXTURES_TTL_MS = 30 * 60 * 1000 // 30 minutes

interface CacheEntry {
  fixtures: EPLFixture[]
  fetchedAt: number
}

let fixturesCache: CacheEntry | null = null

/**
 * FPL team ID → 3-letter club code mapping. Used as a fallback when the
 * bootstrap-static team `short_name` isn't a recognizable 3-letter code.
 *
 * The bootstrap endpoint is the source of truth for the CURRENT season's team
 * list — this map is a normalization layer, not the primary lookup.
 *
 * Bindings verified against bootstrap-static on 2026-12-22 (GW16 current).
 * The 2026 promotion/relegation flip moved Man Utd to 16, Newcastle to 17
 * and assigned Coventry 7, Hull 11, Ipswich 12, Leeds 13 and Sunderland 20.
 */
const FPL_ID_TO_CODE: Record<number, string> = {
  1: 'ARS',  // Arsenal
  2: 'AVL',  // Aston Villa
  3: 'BOU',  // Bournemouth
  4: 'BRE',  // Brentford
  5: 'BHA',  // Brighton
  6: 'CHE',  // Chelsea
  7: 'COV',  // Coventry City — promoted 2026
  8: 'CRY',  // Crystal Palace
  9: 'EVE',  // Everton
  10: 'FUL', // Fulham
  11: 'HUL', // Hull City — promoted 2026
  12: 'IPS', // Ipswich Town — promoted 2026
  13: 'LEE', // Leeds — promoted 2026
  14: 'LIV', // Liverpool
  15: 'MCI', // Manchester City
  16: 'MUN', // Manchester United
  17: 'NEW', // Newcastle United
  18: 'NFO', // Nottingham Forest
  19: 'TOT', // Tottenham Hotspur
  20: 'SUN', // Sunderland — promoted 2026
}

/** Map a club name to a 3-letter code via fuzzy match against common aliases. */
function nameToCode(name: string): string | null {
  const lower = name.toLowerCase().trim()
  const ALIASES: Record<string, string> = {
    arsenal: 'ARS',
    'aston villa': 'AVL',
    bournemouth: 'BOU',
    brentford: 'BRE',
    brighton: 'BHA',
    'brighton and hove albion': 'BHA',
    chelsea: 'CHE',
    'crystal palace': 'CRY',
    everton: 'EVE',
    fulham: 'FUL',
    liverpool: 'LIV',
    'man city': 'MCI',
    'manchester city': 'MCI',
    'man united': 'MUN',
    'manchester united': 'MUN',
    'man utd': 'MUN',
    newcastle: 'NEW',
    'newcastle united': 'NEW',
    'nottingham forest': 'NFO',
    forest: 'NFO',
    tottenham: 'TOT',
    'tottenham hotspur': 'TOT',
    spurs: 'TOT',
    'west ham': 'WHU',
    'west ham united': 'WHU',
    wolves: 'WOL',
    'wolverhampton wanderers': 'WOL',
    wolverhampton: 'WOL',
    leicester: 'LEI',
    'leicester city': 'LEI',
    leeds: 'LEE',
    'leeds united': 'LEE',
    burnley: 'BUR',
    southampton: 'SOU',
    ipswich: 'IPS',
    'ipswich town': 'IPS',
    luton: 'LUT',
    'luton town': 'LUT',
    sheffield: 'SHU',
    'sheffield united': 'SHU',
    norwich: 'NOR',
    'norwich city': 'NOR',
    'west brom': 'WBA',
    'west bromwich albion': 'WBA',
    sunderland: 'SUN',
    coventry: 'COV',
    'coventry city': 'COV',
    hull: 'HUL',
    'hull city': 'HUL',
  }
  return ALIASES[lower] ?? null
}

/**
 * Format a kickoff time as a compact human label.
 *
 *   - Same day  →  "Today 20:00"
 *   - Tomorrow  →  "Tomorrow 15:00"
 *   - This week →  "Sat 15:00" / "Sun 16:30"
 *   - Later     →  "Aug 15, 20:00"
 */
function formatKickoffLabel(date: Date): string {
  const now = new Date()
  const kickoff = new Date(date)
  const sameDay =
    now.getFullYear() === kickoff.getFullYear() &&
    now.getMonth() === kickoff.getMonth() &&
    now.getDate() === kickoff.getDate()

  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  const isTomorrow =
    tomorrow.getFullYear() === kickoff.getFullYear() &&
    tomorrow.getMonth() === kickoff.getMonth() &&
    tomorrow.getDate() === kickoff.getDate()

  const hh = String(kickoff.getHours()).padStart(2, '0')
  const mm = String(kickoff.getMinutes()).padStart(2, '0')
  const timeStr = `${hh}:${mm}`

  if (sameDay) return `Today ${timeStr}`
  if (isTomorrow) return `Tomorrow ${timeStr}`

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const diffDays = Math.round(
    (new Date(kickoff.getFullYear(), kickoff.getMonth(), kickoff.getDate()).getTime() -
      new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
      (24 * 60 * 60 * 1000),
  )

  if (diffDays >= 0 && diffDays < 7) {
    return `${dayNames[kickoff.getDay()]} ${timeStr}`
  }

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${monthNames[kickoff.getMonth()]} ${kickoff.getDate()}, ${timeStr}`
}

/** Fetch with a 6-second timeout. */
async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6000)
  try {
    return await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
      // FPL API doesn't require a User-Agent but is friendlier with one.
      cache: 'no-store',
    })
  } finally {
    clearTimeout(timeout)
  }
}

/** FPL bootstrap-static team entry shape (only the fields we use). */
interface FPLTeam {
  id: number
  name: string
  short_name: string
}

/** FPL fixtures entry shape (only the fields we use). */
interface FPLFixture {
  id: number
  event: number | null
  team_h: number
  team_a: number
  team_h_score: number | null
  team_a_score: number | null
  kickoff_time: string
  finished: boolean
  started: boolean
  minutes: number
  venue?: string
}

/**
 * Resolve FPL team IDs to { code, name } pairs via the bootstrap-static
 * endpoint. Missing team data cannot reliably identify a fixture.
 */
async function resolveTeams(): Promise<Map<number, { code: string; name: string }>> {
  const out = new Map<number, { code: string; name: string }>()
  try {
    const res = await fetchWithTimeout(FPL_BOOTSTRAP_URL)
    if (res.ok) {
      const data = (await res.json()) as { teams?: FPLTeam[] }
      if (Array.isArray(data.teams)) {
        for (const t of data.teams) {
          const code =
            nameToCode(t.name) ??
            (t.short_name && t.short_name.length === 3
              ? t.short_name.toUpperCase()
              : null) ??
            FPL_ID_TO_CODE[t.id] ??
            null
          if (code) {
            out.set(t.id, { code, name: t.name })
          }
        }
        if (out.size > 0) return out
      }
    }
  } catch (err) {
    console.warn('[epl-fixtures] bootstrap-static failed:', err)
  }

  return out
}

/**
 * Fetch upcoming EPL fixtures from the FPL API.
 *
 * Returns fixtures sorted by kickoff time ascending. The caller may slice
 * the result to the desired limit (default 8).
 */
let schedule: { data: FPLFixture[]; expires: number } | undefined
let reading: Promise<FPLFixture[]> | undefined

// Share the same calendar across fixture and board requests, including concurrent cold starts.
export async function fixtureSchedule(): Promise<FPLFixture[]> {
  if (schedule && Date.now() < schedule.expires) return schedule.data
  if (!reading) reading = (async () => {
    try {
      const res = await fetchWithTimeout(FPL_FIXTURES_URL)
      if (!res.ok) throw Error('Unavailable schedule')
      const data: FPLFixture[] = await res.json()
      if (!Array.isArray(data) || !data.length) throw Error('Empty schedule')
      schedule = { data, expires: Date.now() + 120000 }
      return data
    } catch {
      // Previously started fixtures remain safe during a temporary outage.
      return schedule?.data ?? []
    }
  })().finally(() => { reading = undefined })
  return reading
}

async function fetchFromFPL(): Promise<EPLFixture[]> {
  const [teams, data] = await Promise.all([resolveTeams(), fixtureSchedule()])
  if (!teams.size) return []

  const now = Date.now()
  const mapped: EPLFixture[] = []

  for (const f of data) {
    if (!f.kickoff_time) continue // fixtures without a kickoff time are TBD
    const home = teams.get(f.team_h)
    const away = teams.get(f.team_a)
    if (!home || !away) continue // unknown team ID (shouldn't happen)

    const kickoff = new Date(f.kickoff_time)
    if (Number.isNaN(kickoff.getTime())) continue

    if (f.finished || f.started || kickoff.getTime() <= now) continue

    mapped.push({
      id: `fpl:${f.id}`,
      homeTeamCode: home.code,
      homeTeamName: home.name,
      homeTeamBadge: '⚽',
      awayTeamCode: away.code,
      awayTeamName: away.name,
      awayTeamBadge: '⚽',
      kickoffAt: kickoff,
      kickoffLabel: formatKickoffLabel(kickoff),
      competition: 'Premier League',
      matchweek: f.event ?? 0,
      venue: f.venue,
      status: 'upcoming',
      homeScore: f.team_h_score ?? undefined,
      awayScore: f.team_a_score ?? undefined,
    })
  }

  mapped.sort((a, b) => a.kickoffAt.getTime() - b.kickoffAt.getTime())

  return mapped
}

// The cache holds the full schedule so a kickoff or larger request can refill the list.
export async function fetchUpcomingEPLFixtures(limit = 8): Promise<EPLFixture[]> {
  if (!fixturesCache || Date.now() - fixturesCache.fetchedAt >= FIXTURES_TTL_MS) {
    try {
      const fixtures = await fetchFromFPL()
      if (!fixtures.length) return []
      fixturesCache = { fixtures, fetchedAt: Date.now() }
    } catch (err) {
      console.warn('[epl-fixtures] FPL fetch failed', err)
      return []
    }
  }
  const now = Date.now()
  // Prune before slicing even on cache hits. Keep the original TTL and refill order.
  fixturesCache.fixtures = fixturesCache.fixtures.filter(
    f => f.status === 'upcoming' && f.kickoffAt.getTime() > now,
  )
  return fixturesCache.fixtures.slice(0, limit)
}

/**
 * Clear the in-process cache. Exposed for admin/tests; not used in normal
 * operation.
 */
export function clearFixturesCache(): void {
  fixturesCache = null
  schedule = undefined
}
