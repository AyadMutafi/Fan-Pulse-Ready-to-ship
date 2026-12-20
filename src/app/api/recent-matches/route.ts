import { leagueTable, type LeagueTable } from '@/lib/epl-table'
import { readablePost } from '@/lib/fan-post'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { findEPLTeam } from '@/lib/epl-teams'
import { fetchBootstrap, fetchFixtures, resolveTeamCodes } from '@/lib/fpl-api'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/recent-matches
 *
 * Check FPL on the homepage refresh cadence. Preserve stored match IDs for
 * fan discussions and serve saved results if the source is unavailable.
 * The limit applies separately to EPL results and archived World Cup rows.
 */
export async function GET(request: NextRequest) {
  const ip = getClientIp(request)
  const rl = rateLimit(`recent-matches:${ip}`, 20, 60_000)
  if (!rl.ok) {
    return NextResponse.json(
      { error: 'Too many requests — please slow down' },
      {
        status: 429,
        headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) },
      },
    )
  }

  const { searchParams } = new URL(request.url)
  const rawLimit = Number(searchParams.get('limit') ?? '12')
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(50, Math.floor(rawLimit))) : 12

  try {
    const [stored, fixtures, bootstrap] = await Promise.all([
      db.leagueMatch.findMany({ where: { league: 'EPL', season: '2026-27' } })
        .catch(() => null),
      fetchFixtures(300_000),
      fetchBootstrap(),
    ])
    const now = Date.now()
    const results = new Map<string, {
      id: string
      fplFixtureId?: number | null
      homeTeamCode: string
      awayTeamCode: string
      homeScore: number | null
      awayScore: number | null
      kickoffAt: Date
      matchweek: number
      status: string
      provisional: boolean
    }>()
    // Each home/away pairing occurs once per Premier League season.
    const saved = new Map((stored ?? []).map(row => [row.homeTeamCode + ':' + row.awayTeamCode, row]))
    const names = new Map<string, string>()
    for (const [key, row] of saved) {
      if (row.status === 'completed' && row.kickoffAt.getTime() <= now) {
        results.set(key, { ...row, provisional: false })
      }
    }

    let standings: LeagueTable = null
    let checked = false
    if (bootstrap && fixtures?.length && bootstrap.teams.every(team => typeof team?.name === 'string')) {
      const teams = resolveTeamCodes(bootstrap.teams)
      const ids = new Set(bootstrap.teams.map(team => team.id))
      for (const fixture of fixtures) {
        if (!fixture?.event || !fixture.kickoff_time || !Number.isInteger(fixture.id)) continue
        if (!ids.has(fixture.team_h) || !ids.has(fixture.team_a)) continue
        const kickoffAt = new Date(fixture.kickoff_time)
        const time = kickoffAt.getTime()
        if (!(time >= Date.UTC(2026, 6, 1) && time < Date.UTC(2027, 6, 1) && time <= now)) continue
        const home = teams.get(fixture.team_h)
        const away = teams.get(fixture.team_a)
        if (!home || !away) continue
        const key = home.code + ':' + away.code
        const provisional = fixture.finished !== true && fixture.finished_provisional === true
        if (fixture.finished !== true && !provisional) continue
        const { team_h_score: homeScore, team_a_score: awayScore } = fixture
        if (homeScore == null || awayScore == null || !Number.isInteger(homeScore) ||
            !Number.isInteger(awayScore) || homeScore < 0 || awayScore < 0) continue
        checked = true
        if (provisional && results.has(key)) continue
        names.set(home.code, home.name)
        names.set(away.code, away.name)
        results.set(key, {
          id: saved.get(key)?.id ?? `fpl:${fixture.id}`,
          fplFixtureId: fixture.id,
          homeTeamCode: home.code, awayTeamCode: away.code,
          homeScore, awayScore, kickoffAt, matchweek: fixture.event,
          status: 'completed', provisional,
        })
      }
      // Use the full season feed before limiting the homepage to ten results.
      const roster = bootstrap.teams.flatMap(team => teams.get(team.id) ?? [])
      const pairings = new Set(fixtures.map(f => f?.team_h + ':' + f?.team_a))
      if (checked && roster.length === 20 && pairings.size === 380 && fixtures.length === 380) {
        standings = leagueTable(roster, [...results.values()])
      }
    }
    if (!stored && !checked) throw new Error('EPL results unavailable')

    const recent = [...results.values()]
      .sort((a, b) => b.kickoffAt.getTime() - a.kickoffAt.getTime())
      .slice(0, limit)
    const upcoming = [...saved.entries()]
      .filter(([key, row]) => !results.has(key) && row.status === 'upcoming' && row.kickoffAt.getTime() > now)
      .map(([, row]) => ({ ...row, provisional: false }))
      .sort((a, b) => a.kickoffAt.getTime() - b.kickoffAt.getTime())
      .slice(0, 3)

    // A single read for the visible fixtures. Paid searches stay behind the discussion button.
    const monitors = await db.feedMonitor.findMany({
      where: { matchId: { in: recent.map(match => match.id) }, createdAt: { gte: new Date(now - 48 * 3600_000) } },
      orderBy: { createdAt: 'desc' },
      take: 60,
      select: {
        matchId: true,
        posts: {
          orderBy: { postedAt: 'desc' }, take: 6,
          select: { author: true, content: true, url: true, postedAt: true },
        },
      },
    }).catch(() => [])
    const previews = new Map<string, { author: string; excerpt: string; url: string }>()
    for (const monitor of monitors) {
      if (!monitor.matchId || previews.has(monitor.matchId)) continue
      const post = monitor.posts.find(p => p.author.trim() && readablePost(p) && p.postedAt.getTime() <= now &&
        /^https:\/\/(?:(?:x|twitter)\.com\/[^/]+\/status\/\d+|(?:www\.)?reddit\.com\/r\/[^/]+\/comments\/)/i.test(p.url))
      if (post) previews.set(monitor.matchId, {
        author: post.author, url: post.url,
        excerpt: post.content.length > 150 ? post.content.slice(0, 149).trimEnd() + '…' : post.content,
      })
    }
    function team(code: string) {
      const club = findEPLTeam(code)
      return { code, name: club?.name ?? names.get(code) ?? code, flag: club?.badge ?? '⚽', sentiment: null }
    }
    const eplMatches = [...recent, ...upcoming].map(m => ({
      id: m.id,
      fixtureId: m.fplFixtureId ?? null,
      homeTeam: team(m.homeTeamCode),
      awayTeam: team(m.awayTeamCode),
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      score: m.homeScore !== null && m.awayScore !== null ? `${m.homeScore} - ${m.awayScore}` : 'vs',
      status: m.status,
      provisional: m.provisional,
      savedOnly: !checked,
      preview: previews.get(m.id),
      league: 'EPL',
      group: `Matchweek ${m.matchweek}`,
      minute: null,
      matchDate: m.kickoffAt.toISOString(),
    }))

    // ── 2. Fetch WC matches (Match table) ───────────────────────────────────
    const wcMatchesRaw = await db.match.findMany({
      where: { league: 'WC', status: 'completed' },
      orderBy: { matchDate: 'desc' },
      take: limit,
    }).catch(() => [])

    const wcMatches = wcMatchesRaw.map((m) => ({
      id: m.id,
      homeTeam: {
        code: m.homeTeamCode,
        name: m.homeTeamName,
        flag: m.homeTeamFlag,
        sentiment: m.homeSentiment,
      },
      awayTeam: {
        code: m.awayTeamCode,
        name: m.awayTeamName,
        flag: m.awayTeamFlag,
        sentiment: m.awaySentiment,
      },
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      score: `${m.homeScore} - ${m.awayScore}`,
      status: m.status,
      league: 'WC',
      group: m.group,
      minute: m.minute,
      matchDate: m.matchDate?.toISOString() ?? null,
    }))

    // ── 3. Merge: EPL first (active season), WC second (archived) ───────────
    const allMatches = [...eplMatches, ...wcMatches]

    return NextResponse.json(
      {
        matches: allMatches,
        standings,
        eplCount: eplMatches.length,
        wcCount: wcMatches.length,
        total: allMatches.length,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      },
    )
  } catch (error) {
    console.error('[api/recent-matches] Error:', error)
    return NextResponse.json(
      { matches: [], error: 'Failed to fetch matches' },
      { status: 503 },
    )
  }
}
