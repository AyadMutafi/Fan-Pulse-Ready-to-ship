import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import ts from 'typescript'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// Before #9 merges, explicitly test its immutable head in the integration suite.
// After rebasing onto that merge, omit this variable to test working-tree code.
const reviewRef = process.env.BALLON_DOR_LIB_REF
const read = (file, ref) => ref
  ? execFileSync('git', ['show', `${ref}:${file}`], { cwd: root, encoding: 'utf8' })
  : readFileSync(path.join(root, file), 'utf8')
function compile(source, imports = {}) {
  const result = { exports: {} }
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  vm.runInNewContext(code, { exports: result.exports, module: result, console, Date,
    require: name => { assert.ok(name in imports, `Unexpected import ${name}`); return imports[name] },
  })
  return result.exports
}
const elite = compile(read('src/lib/verified-team-of-tournament.ts'))
const lib = compile(read('src/lib/ballon-dor.ts', reviewRef), { './verified-team-of-tournament': elite })
const main = compile(read('src/lib/ballon-dor.ts', 'f2f4a30704d34e88252c3a0f2bb558dcb4abbb40'), { './verified-team-of-tournament': elite })
const plain = value => JSON.parse(JSON.stringify(value))

test('PR #9 preserves all 13 entries, scores and origin audit', () => {
  assert.equal(lib.VERIFIED_BALLON_DOR_CONTENDERS.length, 13)
  assert.deepEqual(plain(lib.VERIFIED_BALLON_DOR_CONTENDERS), plain(main.VERIFIED_BALLON_DOR_CONTENDERS))
  assert.deepEqual(plain(lib.auditContenderOrigins()), [])
  assert.deepEqual(plain(lib.getBallonDorContenders().map(p => p.ballonDorScore)), [94, 93, 91, 90, 89, 88, 86, 85, 84, 83, 82, 81, 80])
})
test('framing returns the constant itself, retaining fixed date and additive fields', () => {
  assert.equal(lib.getBallonDorFraming(), lib.BALLON_DOR_FRAMING)
  assert.equal(lib.getBallonDorFraming().lastUpdated, '2026-07-22')
  assert.equal(lib.getBallonDorFraming().status, 'concluded')
  assert.equal(lib.getBallonDorFraming().nextRace, "Fans' Choice — EPL pilot (coming soon)")
  assert.equal(lib.getBallonDorFraming().subtitle, '2026 race concluded — archival fan-sentiment ranking')
  assert.equal(lib.getBallonDorFraming().ceremonyDate, 'October 2026 (concluded)')
  for (const oldField of Object.keys(main.BALLON_DOR_FRAMING)) assert.ok(oldField in lib.BALLON_DOR_FRAMING)
})
function route(findMany) {
  return compile(read('src/app/api/ballon-dor/route.ts'), {
    'next/server': { NextResponse: Response },
    '@/lib/rate-limit': { rateLimit: () => ({ ok: true }), getClientIp: () => 'test' },
    '@/lib/cors': { setCorsHeaders: () => {}, handleOptions: () => new Response() },
    '@/lib/ballon-dor': lib,
    '@/lib/db': { db: { ballonDorContender: { findMany } } },
  })
}
for (const mode of ['db', 'empty-db', 'failed-db']) {
  test(`actual API route preserves additive fields through ${mode} and cached response`, async () => {
    const rows = plain(lib.getBallonDorContenders())
    const api = route(async () => {
      if (mode === 'failed-db') throw new Error('isolated test database unavailable')
      return mode === 'db' ? rows : []
    })
    const response = await api.GET(new Request('http://localhost/api/ballon-dor'))
    const data = await response.json()
    assert.equal(response.status, 200)
    assert.deepEqual(data.framing, plain(lib.BALLON_DOR_FRAMING))
    assert.equal(data.contenders.length, 13)
    assert.equal(data.framing.status, 'concluded')
    assert.equal(data.framing.nextRace, "Fans' Choice — EPL pilot (coming soon)")
    const cached = await (await api.GET(new Request('http://localhost/api/ballon-dor'))).json()
    assert.equal(cached.cached, true)
    assert.deepEqual(cached.framing, data.framing)
  })
}
