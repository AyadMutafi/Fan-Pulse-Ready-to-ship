import assert from 'node:assert/strict'
import { deadline } from '../src/lib/day-one.ts'
import { club } from '../src/lib/round-feeds.ts'
import { redditEnabled, redditSession } from '../src/lib/social-week.ts'

async function get(url, headers = {}) {
  const response = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw Error('Historical source unavailable (HTTP ' + response.status + ')')
  return response.json()
}

export async function collect(ids, env) {
  assert(redditEnabled(env) && env.REDDIT_NO_COST === '1', 'Approved no-cost Reddit access required')
  assert(ids.length <= 100 && ids.every(id => /^[a-z0-9]+$/.test(id)))
  const headers = await redditSession(env)
  const query = new URLSearchParams({ id: ids.map(id => 't1_' + id).join(','), raw_json: '1', limit: '100' })
  return get('https://oauth.reddit.com/api/info?' + query, headers)
}

export async function timingFromFeed(env) {
  const rounds = JSON.parse(env.EPL_REVIEWED_ROUNDS ?? '[]')
  if (!rounds.length) return null
  const root = 'https://fantasy.premierleague.com/api/'
  const [fixtures, { teams }] = await Promise.all([get(root + 'fixtures/'), get(root + 'bootstrap-static/')])
  return { fixtures, teams, rounds }
}

function utc(s) {
  return typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s.replace(/(\d\d:\d\d:\d\d)Z$/, '$1.000Z')
}

// Conservative pilot scope: only standard ten-game rounds with all 20 teams.
export function windowFor(row, team, timing, now = Date.now()) {
  if (!timing) return null
  const { fixtures, teams, rounds } = timing
  const games = fixtures.filter(f => f.event === row.week)
  const match = rounds.filter(r => r.week === row.week)
  if (match.length !== 1 || !match[0].finishes || games.length !== 10 ||
      new Set(games.map(g => g.id)).size !== 10) return null
  const round = match[0]
  const names = new Map(teams.map(t => [t.id, club(t.name)]))
  const played = games.flatMap(g => [names.get(g.team_h), names.get(g.team_a)])
  if (teams.length !== 20 || names.size !== 20 || played.some(n => !n) || new Set(played).size !== 20)
    return null
  if (games.some(g => !Number.isSafeInteger(g.id) || g.finished !== true || !utc(g.kickoff_time) ||
      !utc(round.finishes[g.id]) || Date.parse(round.finishes[g.id]) > now)) return null
  const end = deadline(round, games)
  if (!end || end > now) return null
  const target = games.filter(g => {
    const pair = [names.get(g.team_h), names.get(g.team_a)]
    return g.kickoff_time.slice(0, 10) === row.fixtureDate &&
      pair.includes(club(team)) && pair.includes(club(row.opponent))
  })
  return target.length === 1 ? { start: Date.parse(target[0].kickoff_time), end } : null
}

export function check(row, post, window, now = Date.now()) {
  if (!post) return { status: 'missing-metadata' }
  const [, , sub, , thread, , id] = new URL(row.comment).pathname.split('/')
  if (post.id !== id || post.link_id !== 't3_' + thread ||
      typeof post.subreddit !== 'string' || post.subreddit.toLowerCase() !== sub.toLowerCase() ||
      post.removed_by_category || post.edited !== false || typeof post.author !== 'string' || !post.author.trim() || /^(?:\[deleted\]|automoderator)$|bot$/i.test(post.author) ||
      typeof post.body !== 'string' || !post.body.includes(row.fragment) ||
      !Number.isSafeInteger(post.created_utc) || post.created_utc <= 0 || post.created_utc * 1000 > now)
    return { status: 'invalid-metadata' }
  const time = post.created_utc * 1000
  const created = new Date(time).toISOString()
  if (!window) return { status: 'missing-timing', created }
  const status = time < window.start ? 'before-kickoff' : time >= window.end ? 'late' : 'in-window'
  return { status, created, kickoff: new Date(window.start).toISOString(), cutoff: new Date(window.end).toISOString() }
}
