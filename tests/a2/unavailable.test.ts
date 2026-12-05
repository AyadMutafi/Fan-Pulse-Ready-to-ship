import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { original, xIdentity } from '../../src/lib/transfer-pulse/original'

test('A plausible URL alone cannot establish an original author or event time', async () => {
  assert.equal(
    xIdentity('https://x.com/reporter/status/barcola-liv-2026'),
    null,
  )
  const url = 'https://x.com/fixture/status/1234567890123456789'
  const base = {
    id_str: '1234567890123456789',
    user: { screen_name: 'fixture' },
    text: 'Synthetic test content',
    created_at: '2026-10-01T00:00:00Z',
  }
  let payload: unknown = base
  mock.method(
    globalThis,
    'fetch',
    async () => new Response(JSON.stringify(payload)),
  )
  try {
    assert.equal((await original(url))?.event, '2026-10-01T00:00:00.000Z')
    payload = { ...base, user: { screen_name: 'different' } }
    assert.equal(await original(url), null)
    payload = { ...base, created_at: null }
    assert.equal(await original(url), null)
    payload = { ...base, id_str: '9876543210123456789' }
    assert.equal(await original(url), null)
  } finally {
    mock.restoreAll()
  }
})

test('Unsupported public aggregates have null denominators and no ranked rows', async () => {
  for (const route of [
    await import('../../src/app/api/social-sentiment/route'),
    await import('../../src/app/api/ballon-dor/route'),
    await import('../../src/app/api/fpl/captain-pulse/route'),
    await import('../../src/app/api/sentiments/route'),
  ]) {
    const response = await route.GET(new Request('https://fixture.invalid'))
    const result = await response.json()
    assert.equal(result.available, false)
    assert.equal(result.count, null)
    assert.equal(result.score, null)
    assert.equal(result.asOf, null)
    assert.equal(result.status, 'Awaiting enough fan reactions')
    for (const key of [
      'posts',
      'summaries',
      'contenders',
      'candidates',
      'players',
    ]) {
      if (key in result) assert.deepEqual(result[key], [])
    }
  }
})
