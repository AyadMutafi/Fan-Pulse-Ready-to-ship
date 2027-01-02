// Private worker only. Reuse the historical reviewed X whitelist contract and
// verification, never grant review to a discovery link or classifier output.
import { readFile, rename, writeFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { calendar, read, timing } from './free-round.mjs'
import { linkedOriginals, discussionSource } from './free-evidence.mjs'
import { historicalElements, lineup } from './history-discovery.mjs'
import { dictionary } from './player-coverage.mjs'
import { reviewedPosts } from './recover-history.mjs'
import { liveUrl } from '../src/lib/round-feeds.ts'
import { ballotSeason } from '../src/lib/player-ballot.ts'
import { promote } from '../src/lib/weekly-promotion.ts'

export async function exportWeek(week, dir, out, load = read, now = Date.now()) {
  if (!Number.isInteger(week) || week < 17 || week > 38) throw Error('Invalid week')
  const json = async (file) => JSON.parse(await readFile(join(dir, file), 'utf8'))
  const state = await json('2026-' + week + '.json')
  const approved = await json('reviewed-history-x.json')
  if (state.week !== week || state.season !== 2026 || state.reviewOnly !== true || !Array.isArray(approved))
    throw Error('Invalid review inputs')
  const originals = linkedOriginals(state)
  const reviews = approved.filter(
    (p) =>
      p.week === week &&
      p.role === 'supporter' &&
      originals.some((o) => o.fixture === p.fixture && o.url === p.url) &&
      !discussionSource(p.url),
  )
  if (!reviews.length) return false
  const { boot, fixtures, season } = await calendar(load)
  if (season !== state.season) throw Error('Wrong season')
  const games = fixtures.filter((g) => g.event === week)
  const window = await timing(games, boot.teams, load, now)
  if (!window || now < window.cutoff) return false
  const rows = (await load(liveUrl(week))).elements
  const elements = historicalElements(games, boot.elements)
  const aliases = dictionary(elements)
  const players = new Map()
  for (const game of games) {
    const squad = lineup(game, elements, boot.teams, rows)
    const hits = await reviewedPosts(reviews, game, squad, aliases, window.cutoff, (_, url) => load(url))
    for (const { player, post } of hits) {
      const entry = players.get(player.playerId) ?? { ...player, posts: [] }
      entry.posts.push(post)
      players.set(player.playerId, entry)
    }
  }
  const edition = promote(week, window.cutoff, {
    matchweek: week,
    publishedAt: new Date(window.cutoff).toISOString(),
    players: [...players.values()],
  })
  if (!edition) return false
  const file = join(out, ballotSeason + '-' + week + '.json')
  const temp = file + '.' + process.pid + '.tmp'
  await writeFile(temp, JSON.stringify({ edition, round: { week, finishes: window.finishes } }), {
    mode: 0o600,
    flag: 'wx',
  })
  await rename(temp, file)
  return true
}

// Opt-in Hermes pass. Skip unchanged completed exports.
export async function exportPending(dir, out, now = Date.now()) {
  const file = join(dir, 'reviewed-history-x.json')
  const modified = async (path) =>
    stat(path)
      .then((s) => s.mtimeMs)
      .catch((err) => {
        if (err.code === 'ENOENT') return 0
        throw err
      })
  const updated = await modified(file)
  if (!updated) return
  const reviews = JSON.parse(await readFile(file, 'utf8'))
  const weeks = [...new Set(reviews.filter((r) => r.role === 'supporter').map((r) => r.week))]
  for (const week of weeks.sort((a, b) => b - a)) {
    if (!Number.isInteger(week) || week < 17 || week > 38) continue
    const checkpoint = join(dir, '2026-' + week + '.json')
    if (
      !(await modified(checkpoint)) ||
      (await modified(join(out, ballotSeason + '-' + week + '.json'))) >= updated
    )
      continue
    const { timing, checked } = JSON.parse(await readFile(checkpoint, 'utf8'))
    if (!(timing?.cutoff <= now && checked >= timing.cutoff)) continue
    if (reviews.filter((p) => p.week === week && p.role === 'supporter').length < 10) continue
    if (await exportWeek(week, dir, out, read, now)) return
  }
}

if (import.meta.main) {
  const ok = await exportWeek(
    Number(process.argv[2]),
    process.env.FP_PRIVATE_DIR,
    process.env.FP_REVIEWED_DIR,
  )
  console.log(ok ? 'Reviewed export ready' : 'No qualifying export')
}
