import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ts from 'typescript'
import { PrismaClient } from '@prisma/client'
import * as matchday from '../src/lib/matchday.ts'

test('club ballot persists one editable reason and restricts the split to voters', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'club-vote-'))
  const db = new PrismaClient({ datasourceUrl: 'file:' + join(dir, 'votes.db') })
  t.after(async () => {
    await db.$disconnect()
    rmSync(dir, {recursive: true, force: true})
  })
  const sql = readFileSync(new URL('../prisma/votes.sql', import.meta.url), 'utf8')
  await db.$executeRawUnsafe(sql.slice(sql.indexOf('CREATE TABLE FanVote'), sql.indexOf(';')))
  const route = {}
  const deps = {
    '@/lib/matchday': matchday,
    '@/lib/vote-store': { voteDb: () => db },
    '@/lib/rate-limit': { getClientIp: () => 'local', rateLimit: () => ({ok:true}) },
    'next/server': { NextResponse: Response },
  }
  const source = readFileSync(new URL('../src/app/api/fan-vote/route.ts', import.meta.url), 'utf8')
  const code = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}})
  new Function('exports','require',code.outputText)(route, key => deps[key])
  const post = (sessionId, score, reason) => route.POST(new Request('http://localhost/', {
    method:'POST', body:JSON.stringify({sessionId, teamCode:'ars',score,reason}),
  }))
  const get = async session => (await route.GET(new Request('http://localhost/?session=' + session))).json()
  assert.equal((await post('a',75,'Unknown')).status,400)
  assert.equal((await post('a',75,'Tactics')).status,200)
  assert.equal((await get('a')).myVotes[0].reason,'Tactics')
  assert.equal((await get('b')).votes[0].split,undefined)
  await post('b',50)
  await post('a',25,'Defence')
  const result = await get('a')
  assert.deepEqual(result.myVotes,[{teamCode:'ARS',score:25,reason:'Defence'}])
  assert.deepEqual(result.votes,[{teamCode:'ARS',score:38,count:2,split:{positive:0,mixed:1,negative:1}}])
  assert.doesNotMatch(JSON.stringify(await get('b')), /Defence/)
  await post('a',95,null)
  assert.equal((await get('a')).myVotes[0].reason,null)
  assert.equal((await get('')).votes[0].split,undefined)
})
