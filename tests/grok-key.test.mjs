import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const require = createRequire(import.meta.url)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const output = mkdtempSync(join(tmpdir(), 'grok-key-'))
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '--strict', '--target', 'es2022',
  '--module', 'commonjs', '--esModuleInterop', '--skipLibCheck', '--outDir', output,
  'scripts/test-grok-key.ts'], { cwd: root, stdio: 'pipe' })
// Resolve existing runtime dependencies from the isolated compiled directory.
symlinkSync(join(root, 'node_modules'), join(output, 'node_modules'), 'dir')
const compiledFile = join(output, 'test-grok-key.js')
const { runDiagnostics } = require(compiledFile)
after(() => rmSync(output, { recursive: true, force: true }))
const key = 'fixture-' + 'secret-part-'.repeat(35) + 'last'
const now = new Date('2026-12-09T12:00:00Z')
const response = (body, status = 200) => new Response(JSON.stringify(body), { status })
const result = text => response({ output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] }] })
const post = (url = 'https://x.com/fan/status/123', patch = {}) => ({ url, handle: '@fan', text: 'Bukayo Saka was excellent for Arsenal today.', ...patch })
async function run(search, options = {}) {
  const lines = [], calls = []
  const code = await runDiagnostics({ apiKey: key, now, models: 'grok-4.5,grok-4.3', log: l => lines.push(l),
    request: async (url, init) => {
      const body = init.body ? JSON.parse(init.body) : null
      calls.push({ url, init, body })
      assert.equal(init.headers.Authorization, `Bearer ${key}`)
      assert.ok(init.signal instanceof AbortSignal)
      if (url.endsWith('/models')) return response({ data: [{ id: 'grok-3-mini' }] })
      if (url.endsWith('/chat/completions')) {
        assert.equal(body.model, 'grok-3-mini')
        assert.equal(body.temperature, 0.2)
        return response({ choices: [{ message: { content: '{"score":95,"label":"positive","confidence":0.9}' } }] })
      }
      assert.equal(url, 'https://api.x.ai/v1/responses')
      assert.equal(init.method, 'POST')
      assert.deepEqual(body.tools, [{ type: 'x_search', from_date: '2026-12-02' }])
      assert.equal(body.stream, false)
      assert.match(body.input[1].content, /Bukayo Saka Arsenal EPL fan reactions/)
      assert.doesNotMatch(body.input[1].content, /Chelsea/)
      return search(body, calls)
    }, ...options })
  const text = lines.join('\n')
  assert.ok(!text.includes(key))
  return { code, text, calls }
}

test('success retains sentiment/models and counts raw vs filtered/deduplicated posts', async () => {
  const arr = [post(), post(), post('https://example.com/fan/status/45'), post('https://x.com/fan'),
    post('https://twitter.com/fan/status/456'), post('https://x.com/a/status/789', { text: 'short' }), null]
  const r = await run(() => result('```json\n' + JSON.stringify(arr) + '\n```'))
  assert.equal(r.code, 0)
  assert.match(r.text, /rawCount: 7; validCount: 2/)
  assert.match(r.text, /3 passed, 0 failed, 0 billing blocked/)
})
test('valid empty array is a successful finding, not coverage evidence', async () => {
  const r = await run(() => result('[]'))
  assert.equal(r.code, 0)
  assert.match(r.text, /rawCount: 0; validCount: 0/)
})
test('fallback tries next model only on production model-not-found predicate', async () => {
  for (const body of [{ error: 'model_not_found' }, { error: 'does not exist' }, { error: 'not available' }, { error: 'unknown model' }]) {
    const r = await run(model => model.model === 'grok-4.5' ? response(body, 400) : result('[]'))
    assert.equal(r.code, 0)
    assert.deepEqual(r.calls.filter(c => c.body?.tools).map(c => c.body.model), ['grok-4.5', 'grok-4.3'])
  }
  assert.equal((await run(model => model.model === 'grok-4.5' ? response({}, 404) : result('[]'))).code, 0)
})
test('403 reports billing block and exits 2 without fallback or fake post counts', async () => {
  const r = await run(() => response({ error: key }, 403))
  assert.equal(r.code, 2)
  assert.equal(r.calls.filter(c => c.body?.tools).length, 1)
  assert.match(r.text, /BLOCKED: zero credits — team billing action required at console.x.ai \(team 4b7b2471-485a-4280-b740-eb8c747d3931\)/)
  assert.doesNotMatch(r.text, /rawCount|validCount/)
})
test('401, 429, 500 are genuine failures without model fallback', async () => {
  for (const status of [401, 429, 500]) {
    const r = await run(() => response({ error: key }, status))
    assert.equal(r.code, 1)
    assert.equal(r.calls.length, 3)
    assert.ok(!r.text.includes('secret-part-'))
  }
})
test('all models missing, invalid output and network/timeout errors exit 1', async () => {
  for (const reply of [() => response({}, 404), () => response({}), () => result(''), () => result('not JSON'),
    () => result('[broken]'), () => { throw new DOMException('timed out', 'TimeoutError') }]) {
    assert.equal((await run(reply)).code, 1)
  }
})
test('production assistant-string and flat-text response variants work', async () => {
  for (const body of [{ output: [{ type: 'message', role: 'assistant', content: '[]' }] }, { output: [], text: '[]' }]) {
    assert.equal((await run(() => response(body))).code, 0)
  }
})
test('configured model order is respected and output capped at three posts', async () => {
  const r = await run(() => result(JSON.stringify([1, 2, 3, 4].map(n => post(`https://x.com/f/status/${n}`)))), { models: ' custom-model , fallback ' })
  assert.equal(r.calls[2].body.model, 'custom-model')
  assert.match(r.text, /rawCount: 4; validCount: 3/)
})
test('secrets echoed by successful responses and thrown errors are redacted', async () => {
  const r = await run(() => result(JSON.stringify([post(undefined, { text: key })])))
  assert.ok(!r.text.includes('secret-part-'))
  const e = await run(() => { throw new Error(key) })
  assert.ok(!e.text.includes('secret-part-'))
})
test('billing in sentiment/models is caught; genuine failures take precedence', async () => {
  for (const status of [403, 401]) {
    const r = await run(() => result('[]'), { request: async url => url.endsWith('/responses') ? response({}, 403) : response({}, status) })
    assert.equal(r.code, status === 403 ? 2 : 1)
  }
})
test('missing key exits cleanly without calling network', async () => {
  const lines = []
  assert.equal(await runDiagnostics({ apiKey: '', log: l => lines.push(l), request: async () => { throw Error('must not call') } }), 1)
  assert.match(lines.join('\n'), /XAI_API_KEY is not set/)
})

// Exercise the executable entry point too, including its OS exit status.
test('CLI prints a complete masked billing report and exits 2 without a crash', () => {
  const preload = join(output, 'fixture.cjs')
  writeFileSync(preload, `global.fetch = async url => {
    const body = url.endsWith('/models') ? { data: [{ id: 'grok-3-mini' }] } :
      url.endsWith('/chat/completions') ? { choices: [{ message: { content: JSON.stringify({score:95,label:'positive',confidence:0.9}) } }] } :
      { error: 'fixture: zero credits' };
    return new Response(JSON.stringify(body), { status: url.endsWith('/responses') ? 403 : 200 });
  };`)
  const child = spawnSync(process.execPath, ['--require', preload, compiledFile], {
    cwd: root, encoding: 'utf8', env: { ...process.env, XAI_API_KEY: key, XAI_MODEL: 'grok-4.5,grok-4.3', NODE_PATH: join(root, 'node_modules') },
  })
  assert.equal(child.status, 2)
  assert.equal(child.stderr, '')
  assert.ok(!child.stdout.includes(key))
  assert.ok(!child.stdout.includes('secret-part-'))
  assert.match(child.stdout, /2 passed, 0 failed, 1 billing blocked/)
  if (process.env.GROK_DIAGNOSTIC_EVIDENCE === '1') console.log('MOCKED CLI OUTPUT — NOT A LIVE xAI RESPONSE\n' + child.stdout)
})

test('all diagnostic requests use a 45-second timeout', async () => {
  const original = AbortSignal.timeout
  const durations = []
  AbortSignal.timeout = ms => { durations.push(ms); return original(ms) }
  try {
    assert.equal((await run(() => result('[]'))).code, 0)
    assert.deepEqual(durations, [45000, 45000, 45000])
  } finally { AbortSignal.timeout = original }
})
