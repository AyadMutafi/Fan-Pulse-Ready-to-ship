import test from 'node:test'
import assert from 'node:assert/strict'
import { matchDiscussion } from '../src/lib/epl-discussions.ts'

test('match summaries require the correct UTC date and ordered clubs', () => {
  const kickoff = '2026-12-13T14:00:00.000Z'
  assert.equal(matchDiscussion(kickoff, 'ARS', 'BOU').source, 'r/Gunners')
  assert.equal(matchDiscussion(kickoff, 'BOU', 'ARS'), undefined)
  assert.equal(matchDiscussion('2026-12-14', 'ARS', 'BOU'), undefined)
  assert.equal(matchDiscussion(kickoff, 'ARS', 'EVE'), undefined)
})

test('each reviewed discussion has a unique source and no rating fields', () => {
  const fixtures = {
    '2026-12-06': ['TOT:ARS', 'EVE:FUL', 'NEW:SUN'],
    '2026-12-12': ['MCI:CHE', 'FUL:BRE', 'IPS:NEW', 'LIV:LEE'],
    '2026-12-13': ['ARS:BOU', 'BHA:EVE', 'SUN:NFO', 'COV:AVL', 'CRY:MUN'],
  }
  const sources = new Set()
  for (const [date, pairs] of Object.entries(fixtures)) {
    for (const pair of pairs) {
      const discussion = matchDiscussion(date, ...pair.split(':'))
      assert.deepEqual(Object.keys(discussion).sort(), ['source', 'summary', 'url'])
      assert.ok(discussion.summary.trim())
      const url = new URL(discussion.url)
      assert.equal(url.protocol, 'https:')
      assert.ok(['www.reddit.com', 'www.themag.co.uk'].includes(url.hostname))
      assert.ok(!sources.has(url.href))
      sources.add(url.href)
    }
  }
})
