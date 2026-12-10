import { PrismaClient } from '@prisma/client';
import assert from 'node:assert/strict';
const url=process.env.TOTW_QA_DATABASE_URL;
assert(url?.startsWith('file:') && url.endsWith('totw-v2-qa.db'), 'Only a disposable totw-v2-qa.db is permitted');
(async()=>{const db=new PrismaClient({datasources:{db:{url}}});
await db.leagueMatch.create({data:{id:'qa-completed-35',matchweek:35,homeTeamCode:'ARS',awayTeamCode:'CHE',status:'completed',homeScore:1,awayScore:0,kickoffAt:new Date('2026-12-01T12:00:00Z')}});
await db.leagueMatch.createMany({ data: [
  { id: 'qa-completed-32a', matchweek: 32, homeTeamCode: 'NFO', awayTeamCode: 'BHA', status: 'completed', homeScore: 0, awayScore: 0, kickoffAt: new Date('2026-11-23T12:00:00Z') },
  { id: 'qa-completed-32b', matchweek: 32, homeTeamCode: 'BHA', awayTeamCode: 'ARS', status: 'completed', homeScore: 2, awayScore: 1, kickoffAt: new Date('2026-11-26T12:00:00Z') },
] })
const names=['QA Keeper','QA Right Back','QA Centre One','QA Centre Two','QA Left Back','QA Midfield One','QA Playmaker','QA Midfield Two','QA Right Wing','QA Striker','QA Left Wing'];
const positions=['GK','RB','CB','CB','LB','CM','CAM','CM','RW','ST','LW'];
for(const type of ['totw','flops']) await db.teamOfTheWeek.create({data:{id:`qa-${type}`,matchweek:32,type,formation:'4-3-3',publishedAt:new Date('2026-12-01T12:00:00Z'),players:{create:names.map((playerName,order)=>({playerName,teamCode:['BHA','CHE','LIV','MCI'][order%4],position:positions[order],order,pulseScore: type==='totw'?80-order:20+order,sentiment:type==='totw'?85-order:15+order,matchInfo: order === 0 ? '4 goals (0-0 D vs NFO)' : 'Synthetic QA fixture'}))}}});
await db.$disconnect();console.log('Disposable QA DB prepared; no production data modified');})().catch(error => { console.error(error); process.exitCode=1; });
