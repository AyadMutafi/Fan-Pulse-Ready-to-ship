import { voteDb } from '@/lib/vote-store'
import { provider, syncRatings, type Snapshot } from './epl-feed'
import { liveWeeks } from './epl-live'
import { seasonLeaders } from './epl-weekly-editions'

async function snapshots() {
  const data = await voteDb().$queryRaw<Array<{payload:string}>>`SELECT payload FROM EplRatings2026 WHERE payload IS NOT NULL`
  return data.map(r=>JSON.parse(r.payload) as Snapshot)
}

export async function refreshRatings(key:string) {
  const db = voteDb()
  await db.$executeRaw`CREATE TABLE IF NOT EXISTS EplRatings2026
    (fixture INTEGER PRIMARY KEY, checked INTEGER NOT NULL, payload TEXT)`
  const now = Date.now()
  const acquired = await db.$executeRaw`INSERT INTO EplRatings2026 (fixture,checked) VALUES (0,${now})
    ON CONFLICT(fixture) DO UPDATE SET checked=excluded.checked WHERE checked < ${now-10*60000}`
  if (!acquired) return {skipped:true}
  // Negative IDs are retry markers. An incomplete match must not block the rest of the season.
  const delayed = await db.$queryRaw<Array<{fixture:number|bigint;checked:number|bigint}>>`SELECT fixture,checked FROM EplRatings2026 WHERE fixture<0 AND checked>${now}`
  const retries = new Map(delayed.map(r=>[-Number(r.fixture),Number(r.checked)] as const))
  return syncRatings(await snapshots(),provider(key),async f=>{
    await db.$executeRaw`INSERT INTO EplRatings2026 (fixture,checked,payload) VALUES (${f.id},${f.checked},${JSON.stringify(f)})
      ON CONFLICT(fixture) DO UPDATE SET checked=excluded.checked,payload=excluded.payload WHERE checked < excluded.checked`
  },now,retries,async id=>{
    await db.$executeRaw`INSERT OR REPLACE INTO EplRatings2026 (fixture,checked) VALUES (${-id},${now+3600000})`
  })
}

export async function ratingsSummary() {
  const [fixtures, grouped] = await Promise.all([
    snapshots().catch(()=>{ console.warn('[ratings] No fixture cache available'); return [] as Snapshot[] }),
    voteDb().fanVote.groupBy({by:['teamCode'],_avg:{score:true},_count:{score:true}}),
  ])
  const votes = grouped.flatMap(r=>r._avg.score===null?[]:[{teamCode:r.teamCode,count:r._count.score,score:Math.round(r._avg.score)}])
  const weeks = liveWeeks(fixtures,{votes,myVotes:[]})
  const players = fixtures.flatMap(f=>f.players)
  const coverage = {
    fixtures:fixtures.length, players:new Set(players.map(p=>p.id)).size,
    rated:new Set(players.filter(p=>p.rating!==null).map(p=>p.id)).size,
    weighted:new Set(weeks.flatMap(w=>w.players.filter(p=>p.playerId.startsWith('api-')).map(p=>p.playerId))).size,
    through:Math.max(0,...fixtures.map(f=>f.week)), checked:Math.max(0,...fixtures.map(f=>f.checked)),
  }
  return {weeks,fixtures,coverage,leaders:seasonLeaders(weeks),votes}
}
