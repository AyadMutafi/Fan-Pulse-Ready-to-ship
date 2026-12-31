import { NextRequest, NextResponse } from 'next/server'
import { randomUUID, createHash } from 'node:crypto'
import { voteDb } from '@/lib/vote-store'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { fetchFixtures } from '@/lib/fpl-api'
import { fixtureResult } from '@/lib/fixture-result'
import { recentReports } from '@/lib/transfer-pulse/reviewed-reports'
import { validPoll, verdicts } from '@/lib/participation'

// Context polls never enter the player or club scoring pools.
export async function POST(req: NextRequest) {
  const fail = (status: number) => NextResponse.json({ error: 'Vote unavailable' }, { status })
  if (!rateLimit('context:' + getClientIp(req), 15, 60000).ok) return fail(429)
  if (
    req.headers.get('x-fanpulse-ballot') !== '1' ||
    req.headers.get('sec-fetch-site') === 'cross-site' ||
    !req.headers.get('content-type')?.startsWith('application/json')
  )
    return fail(403)
  const { kind, target, vote } = (await req.json().catch(() => null)) ?? {}
  if (!validPoll(kind, target, vote)) return fail(400)
  try {
    if (kind === 'report') {
      if (!recentReports('active', Date.now()).some((r) => r.url === target)) return fail(422)
    } else {
      const games = await fetchFixtures()
      if (!games) return fail(503)
      const match = games.find((g) => g.id === target)
      const start = Date.parse(match?.kickoff_time ?? '')
      if (
        !match ||
        !fixtureResult(match) ||
        !(
          start >= Date.UTC(2026, 6) &&
          start < Date.UTC(2027, 6) &&
          start <= Date.now() &&
          Date.now() - start < 7 * 86400000
        )
      )
        return fail(422)
    }
    const key = 'fp-poll'
    const old = req.cookies.get(key)?.value
    const session = old && /^[a-f0-9-]{36}$/.test(old) ? old : randomUUID()
    const topic = '2026-27:' + kind + ':' + target
    const voter = createHash('sha256')
      .update(topic + session)
      .digest('hex')
    const db = voteDb()
    await db.$executeRaw`CREATE TABLE IF NOT EXISTS ContextPoll (
      topic TEXT NOT NULL,voter TEXT NOT NULL,choice TEXT NOT NULL,
      updated DATETIME DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(topic,voter))`
    const rows = await db.$transaction(async (tx) => {
      if (kind === 'match') {
        await tx.$executeRaw`INSERT INTO ContextPoll(topic,voter,choice) VALUES(${topic},${voter},${vote}) ON CONFLICT(topic,voter) DO NOTHING`
      } else await tx.$executeRaw`INSERT INTO ContextPoll(topic,voter,choice) VALUES(${topic},${voter},${vote})
      ON CONFLICT(topic,voter) DO UPDATE SET choice=excluded.choice,updated=CURRENT_TIMESTAMP`
      return tx.$queryRaw<
        { choice: string; n: bigint; mine: bigint }[]
      >`SELECT choice,count(*) AS n, MAX(CASE WHEN voter=${voter} THEN 1 ELSE 0 END) AS mine FROM ContextPoll WHERE topic=${topic} GROUP BY choice`
    })
    const counts = verdicts.map((v) => Number(rows.find((r) => r.choice === v)?.n ?? 0))
    const total = counts.reduce((a, b) => a + b, 0)
    const res = NextResponse.json(
      { vote:rows.find(r=>Number(r.mine)===1)?.choice, total, counts },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
    res.cookies.set(key, session, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/api/reactions',
      maxAge: 30 * 86400,
    })
    return res
  } catch {
    return fail(503)
  }
}

// One aggregate request for all visible context meters. No identities or ballot rows leave the server.
export async function GET(req:NextRequest) {
  if (!rateLimit('context-read:'+getClientIp(req),30,60000).ok)
    return NextResponse.json({error:'Try later'},{status:429})
  try {
    const db=voteDb()
    const table=await db.$queryRaw<{name:string}[]>`SELECT name FROM sqlite_master WHERE type='table' AND name='ContextPoll'`
    const rows=table.length ? await db.$queryRaw<{topic:string;choice:string;n:bigint}[]>`
      SELECT topic,choice,COUNT(*) AS n FROM ContextPoll
      WHERE topic LIKE '2026-27:%' GROUP BY topic,choice` : []
    const totals:Record<string,number[]>={}
    for(const row of rows){
      const i=verdicts.findIndex(v=>v===row.choice)
      if(i<0 || !/^2026-27:(match|report):/.test(row.topic))continue
      const counts=totals[row.topic]??=[0,0,0]
      counts[i]=Number(row.n)
    }
    return NextResponse.json({totals},{headers:{'Cache-Control':'private, no-store'}})
  } catch {
    return NextResponse.json({error:'Poll totals unavailable'},{status:503})
  }
}
