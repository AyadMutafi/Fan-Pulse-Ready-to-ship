// Node 24, operator-only additive migration. No public endpoint or second vote writer.
import { reactionReasons } from '../src/lib/matchday.ts'
import { playerMoods } from '../src/lib/fan-rating.ts'
import { voteConfig } from '../src/lib/vote-config.ts'

const literal = s => "'" + s.replaceAll("'","''") + "'"
const reasons = reactionReasons.map(r=>literal('CLUB:'+r)).join(',')
const moods = [...playerMoods.map(m=>m.label),'Thrilled','Pleased','Balanced','Concerned','Frustrated'].map(literal).join(',')

// Only app constants enter SQL. Each club-day is the last observed standing,
// never a count of unique humans, or a sum to add across days.
export const statements = [
  `CREATE TABLE IF NOT EXISTS ReactionDay (
    day TEXT NOT NULL, club TEXT NOT NULL, ballots INTEGER NOT NULL,
    positive INTEGER NOT NULL, mixed INTEGER NOT NULL, negative INTEGER NOT NULL,
    PRIMARY KEY(day,club), CHECK(ballots=positive+mixed+negative)
  )`,
  `CREATE VIEW IF NOT EXISTS ClubReactionCounts AS
    SELECT teamCode AS club, COUNT(*) AS ballots,
      SUM(score>=60) AS positive, SUM(score>=50 AND score<60) AS mixed,
      SUM(score<50) AS negative
    FROM FanVote WHERE matchId IS NULL AND score BETWEEN 0 AND 100
    GROUP BY teamCode`,
  `CREATE VIEW IF NOT EXISTS ClubReactionReasons AS
    SELECT teamCode AS club, substr(context,6) AS reason, COUNT(*) AS ballots
    FROM FanVote WHERE matchId IS NULL AND score BETWEEN 0 AND 100 AND context IN (${reasons})
    GROUP BY teamCode,context`,
  `CREATE VIEW IF NOT EXISTS PlayerReactionCounts AS
    SELECT season,week,fixture,player,club,mood,COUNT(*) AS ballots
    FROM PlayerBallot WHERE mood IN (${moods}) GROUP BY season,week,fixture,player,club,mood`,
  ...['INSERT','DELETE','UPDATE'].map(event=>{
    const clubs=event==='UPDATE'?'OLD.teamCode,NEW.teamCode':event==='DELETE'?'OLD.teamCode':'NEW.teamCode'
    return `CREATE TRIGGER IF NOT EXISTS ReactionDay_${event} AFTER ${event} ON FanVote BEGIN
      DELETE FROM ReactionDay WHERE day=date('now') AND club IN (${clubs});
      INSERT INTO ReactionDay SELECT date('now'),club,ballots,positive,mixed,negative
        FROM ClubReactionCounts WHERE club IN (${clubs});
    END`
  }),
  `INSERT OR IGNORE INTO ReactionDay SELECT date('now'),club,ballots,positive,mixed,negative FROM ClubReactionCounts`,
]

export async function install(db) {
  await db.$transaction(async tx=>{
    for(const sql of statements) await tx.$executeRawUnsafe(sql)
    for(const view of ['ClubReactionCounts','PlayerReactionCounts','ClubReactionReasons'])
      await tx.$queryRawUnsafe('SELECT * FROM '+view+' LIMIT 0')
  },{timeout:30000})
}

if(import.meta.main) {
  if(process.argv.length!==3 || process.argv[2]!=='--install') throw Error('Expected --install')
  const config=voteConfig({...process.env,NODE_ENV:'production'})
  const {PrismaClient}=await import('@prisma/client')
  const {PrismaLibSQL}=await import('@prisma/adapter-libsql/web')
  const db=new PrismaClient({adapter:new PrismaLibSQL(config,{timestampFormat:'unixepoch-ms'})})
  try { await install(db); console.log('Private reaction reporting installed') }
  finally { await db.$disconnect() }
}
