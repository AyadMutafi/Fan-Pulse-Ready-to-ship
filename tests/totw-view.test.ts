import { afterEach, expect, test } from 'bun:test'
import { fetchTOTW, scoreToMoodEmoji } from '../src/lib/totw-view'

const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })
function respond(payloads: unknown[]) {
  const urls: string[] = []
  globalThis.fetch = (async (url: string) => {
    urls.push(url)
    return new Response(JSON.stringify(payloads.shift()), { headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch
  return urls
}
test('initial discovery skips empty weeks, then stops at data', async () => {
  const urls = respond([{ matchweek: 8, hasMatchData: false }, { matchweek: 7, hasMatchData: false }, { matchweek: 6, hasMatchData: true }])
  const result = await fetchTOTW(null, 'totw', new AbortController().signal)
  expect(result.matchweek).toBe(6)
  expect(urls).toEqual(['/api/epl/totw?latest=1&type=totw', '/api/epl/totw?matchweek=7&type=totw', '/api/epl/totw?matchweek=6&type=totw'])
})
test('manual empty week stays selected, including Flops', async () => {
  const urls = respond([{ matchweek: 8, hasMatchData: false }])
  expect((await fetchTOTW(8, 'flops', new AbortController().signal)).matchweek).toBe(8)
  expect(urls).toHaveLength(1)
})
test('initial discovery stops at week 1 or an empty database', async () => {
  const urls = respond([{ matchweek: 2, hasMatchData: false }, { matchweek: 1, hasMatchData: false }])
  await fetchTOTW(null, 'totw', new AbortController().signal)
  expect(urls).toHaveLength(2)
  const empty = respond([{ matchweek: 0, hasMatchData: false }])
  await fetchTOTW(null, 'totw', new AbortController().signal)
  expect(empty).toHaveLength(1)
})
test('failures do not masquerade as empty weeks or decrement', async () => {
  const urls = respond([{ matchweek: 8, hasMatchData: false, error: 'unavailable' }])
  await expect(fetchTOTW(null, 'totw', new AbortController().signal)).rejects.toThrow('unavailable')
  expect(urls).toHaveLength(1)
})
test('missing or invalid evidence has no mood; a real zero remains a zero', () => {
  for (const value of [null, undefined, NaN, Infinity, -1, 101, '50']) expect(scoreToMoodEmoji(value)).toBeNull()
  expect(scoreToMoodEmoji(0)).toBe('🤢')
  expect(scoreToMoodEmoji(50)).toBe('😬')
  expect(scoreToMoodEmoji(79)).toBe('🍿')
})

test('provisional selection never converts FPL results or old pulse fields into opinions', async () => {
  const { generateTOTW } = await import('../src/lib/totw-generator')
  const db = {
    leagueMatch: { findMany: async () => [{ homeTeamCode: 'ARS', awayTeamCode: 'BRE', homeScore: 2, awayScore: 1, kickoffAt: new Date() }] },
    leaguePlayer: { findMany: async () => ['MCI','ARS','BRE'].map((teamCode,i) => ({
      name: teamCode, teamCode, id: String(i), fplId: i+1, position: 'GK', sentiment: i*50, pulseScore: 100,
    })) },
    fPLPlayer: { findMany: async () => [1,2,3].map(fplId => ({ fplId, form: 5 })) },
  } as unknown as Parameters<typeof generateTOTW>[0]
  for (const type of ['totw','flops'] as const) {
    const result = await generateTOTW(db, 15, type)
    expect(result.players.length).toBe(1)
    expect(result.players[0].teamCode).toBe(type === 'totw' ? 'ARS' : 'BRE')
    expect(result.players[0].sentiment).toBeNull()
    expect(result.players[0].pulseScore).toBeNull()
  }
})
