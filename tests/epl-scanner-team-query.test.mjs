import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Compile the actual scanner, replacing only network/AI boundaries.
function load(relative, imports = {}, globals = {}) {
  const filename = path.join(__dirname, '..', relative)
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const testModule = { exports: {} }
  vm.runInNewContext(output, {
    module: testModule, exports: testModule.exports,
    require: name => { assert.ok(name in imports, `Unexpected import: ${name}`); return imports[name] },
    console, Date, AbortSignal, setTimeout, ...globals,
  }, { filename })
  return testModule.exports
}
const clubs = load('src/lib/epl-clubs.ts')

for (const [name, code, team, week] of [
  ['Bukayo Saka', 'ARS', 'Arsenal', 14],
  ['Erling Haaland', 'mci', 'Manchester City', undefined],
  ['Cole Palmer', 'CHE', 'Chelsea', 14],
]) {
  test(`scanner uses ${team} and scores returned team-specific fixture posts`, async () => {
    let capturedQuery
    let scored
    const posts = [1, 2, 3].map(n => ({ text: `TEST FIXTURE ${n}: ${name} played well for ${team}` }))
    const scanner = load('src/lib/epl-sentiment-scanner.ts', {
      '@/lib/epl-clubs': clubs,
      '@/lib/grok-x-search': { searchXPostsGeneric: async opts => { capturedQuery = opts.query; return { posts } } },
      '@/lib/ai/sentiment': { scoreSentiment: async texts => {
        scored = texts
        return { ok: true, analyses: texts.map(() => ({ sentiment: 80, topQuote: null })) }
      } },
    }, { fetch: async () => ({ ok: false }) })
    const result = await scanner.scanPlayerSentiment(name, code, week)
    assert.equal(capturedQuery, `${name} ${team} EPL${week ? ` matchweek ${week}` : ''} fan reaction`)
    if (code !== 'CHE') assert.ok(!capturedQuery.includes('Chelsea'))
    assert.ok(scored.every(text => text.includes(team)))
    assert.equal(result.sentimentScore, 80)
    assert.equal(result.error, null)
  })
}
test('unknown code rejects before any provider call', async () => {
  const scanner = load('src/lib/epl-sentiment-scanner.ts', {
    '@/lib/epl-clubs': clubs,
    '@/lib/grok-x-search': { searchXPostsGeneric: () => assert.fail('must not search') },
    '@/lib/ai/sentiment': {},
  })
  await assert.rejects(scanner.scanPlayerSentiment('Unknown Player', 'ZZZ'), /Unknown EPL club code/)
})
