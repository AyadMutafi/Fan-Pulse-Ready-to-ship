import ratings from './epl-match-ratings-mw15.json' with { type: 'json' }
import { eplSocialArchive as archive } from './epl-social-archive.ts'
import { extractStatusIdFromXUrl } from './validate-x-url.ts'
import { clubVote, type Votes } from './matchday.ts'
import { evaluatePlayer } from './player-evaluation.ts'
import type { WeeklyAssessment, WeeklyEdition } from './epl-weekly-editions.ts'

const codes: Record<string,string> = {
  Arsenal: 'ARS', Liverpool: 'LIV', Chelsea: 'CHE', 'Nottingham Forest': 'NFO',
  'Manchester United': 'MUN', 'Manchester City': 'MCI',
}
const role: Record<string,string> = {
  'Alexander Isak':'FW', 'Alexis Mac Allister':'MF', 'Alisson Becker':'GK', 'Antoine Semenyo':'FW',
  'Bruno Fernandes':'MF', 'Bryan Mbeumo':'FW', 'Bukayo Saka':'FW', 'Cole Palmer':'MF',
  'David Raya':'GK', 'Declan Rice':'MF', 'Dominik Szoboszlai':'MF', 'Erling Haaland':'FW',
  'Estêvão':'FW', 'Florian Wirtz':'MF', 'Gabriel Magalhães':'DF', 'Gianluigi Donnarumma':'GK',
  'Martin Ødegaard':'MF', 'Matheus Cunha':'FW', 'Moisés Caicedo':'MF', 'Morgan Gibbs-White':'MF',
  'Phil Foden':'MF', 'Rayan Cherki':'MF', 'Rúben Dias':'DF', 'Viktor Gyökeres':'FW',
  'Virgil van Dijk':'DF', 'William Saliba':'DF',
}

// Frozen links and labels are reviewed at ingest. Join by player, club, date
// and opponent. Never use the season average as an individual match rating.
const appearances = ratings.players.flatMap(player => {
  const sample = archive.find(a => a.name === player.name && a.club === player.club)
  return player.matches.flatMap(game => {
    if (!codes[player.club] || game.minutes <= 0 || !(game.rating > 0 && game.rating <= 10)) return []
    const fixture = sample?.fixtures.find(f => f.date === game.date && f.opponent.split(' · ')[0] === game.opponent)
    const posts = new Map<string, number>()
    for (const post of fixture?.reactions ?? []) {
      const id = extractStatusIdFromXUrl(post.url)
      const value = post.label === 'positive' ? 10000 : post.label === 'mixed' ? 5000 : post.label === 'critical' ? 0 : null
      if (id && value !== null) posts.set(id, value)
    }
    return [{
      week: game.week, playerId: String(player.playerId), name: player.name, clubCode: codes[player.club],
      position: role[player.name] ?? '', evidenceUrl: game.url, playerPosts: posts.size,
      postsUrl: sample && posts.size ? '/epl/watchlist/mw14#' + sample.slug : undefined,
      sentiment: posts.size ? Math.round([...posts.values()].reduce((a,b) => a+b, 0) / posts.size) : null,
      matchRating: Math.round(game.rating * 1000),
    }]
  })
})

export function pilotWeeks(votes: Votes | undefined, reviewed: readonly WeeklyEdition[] = []): WeeklyEdition[] {
  const weeks = new Map<number, WeeklyAssessment[]>()
  for (const edition of reviewed) weeks.set(edition.matchweek, [...edition.players])
  for (const row of appearances) {
    const players = weeks.get(row.week) ?? []
    if (players.some(p => p.playerId === row.playerId || (p.name === row.name && p.clubCode === row.clubCode))) continue
    const club = clubVote(votes, row.clubCode)
    const assessment = { ...row, teamSentiment: club ? Math.round(club.score * 100) : null }
    if (!evaluatePlayer(assessment)) continue
    players.push(assessment)
    weeks.set(row.week, players)
  }
  return Array.from(weeks, ([matchweek, players]) => ({ matchweek, players, publishedAt: ratings.checkedOn }))
}

function key(name: string) {
  const normalized = name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
  return normalized === 'gabriel dos santos magalhães' ? 'gabriel magalhães' : normalized
}

export interface MatchRatingRow {
  playerId: string
  name: string
  clubCode: string
  position: string
  matchRating: number
  ratingValue: number
  evidenceUrl: string
}

// Highest rated tracked appearances for a matchweek, independent of any fan
// sentiment. Consumers must label these rows honestly ("Match rating only")
// and link the real rated match. Presentation fallback only: it never feeds
// evaluatePlayer or cumulative standings, and it never invents sentiment,
// quotes or URLs.
export function matchRatingRowsForWeek(week: number, limit = 10): MatchRatingRow[] {
  return appearances
    .filter(row => row.week === week)
    .sort((a, b) => b.matchRating - a.matchRating || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map(row => ({
      playerId: row.playerId,
      name: row.name,
      clubCode: row.clubCode,
      position: row.position,
      matchRating: row.matchRating,
      ratingValue: row.matchRating / 1000,
      evidenceUrl: row.evidenceUrl,
    }))
}

export function rateLineup<T extends { teamCode: string; playerName: string }>(players: T[], week: number, editions: readonly WeeklyEdition[]) {
  const rows = editions.find(e => e.matchweek === week)?.players ?? []
  return players.map(p => {
    const matches = rows.filter(r => r.clubCode === p.teamCode && key(r.name) === key(p.playerName))
    const row = matches.length === 1 ? matches[0] : undefined
    const rating = row && evaluatePlayer(row)
    return row && rating ? { ...p, ratingScore: rating.units / 1000, method: rating.method,
      evidenceUrl: row.evidenceUrl, playerPosts: row.playerPosts, postsUrl: row.postsUrl } : p
  })
}
