// Owner workstation only, Node 24. Source must be an offline SQLite backup.
import { readFileSync, statSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { PrismaLibSQL } from '@prisma/adapter-libsql/web'
import { voteConfig, transferKey } from '../src/lib/vote-config.ts'

export async function initialize(target, source) {
  const schema = readFileSync(new URL('../prisma/votes.sql', import.meta.url), 'utf8')
  const clubs = source ? await source.fanVote.findMany() : []
  const players = source ? await source.playerBallot.findMany() : []
  const transfers = source ? (await source.transferVote.findMany({
    include: { saga: { select: { playerName: true, toClubCode: true } } },
  })).map(({ saga, ...vote }) => ({ ...vote, sagaId: transferKey(saga) })) : []
  const counts = [clubs.length, players.length, transfers.length]
  await target.$transaction(async tx => {
    for (const sql of schema.split(';')) if (sql.trim()) await tx.$executeRawUnsafe(sql.trim())
    for (const [model, rows] of [['fanVote',clubs], ['playerBallot',players], ['transferVote',transfers]]) {
      for (let i = 0; i < rows.length; i += 50) {
        await tx[model].createMany({data: rows.slice(i, i + 50)})
      }
      if (await tx[model].count() !== rows.length) throw Error('Vote verification failed')
    }
  }, { timeout: 30000 })
  return counts
}

async function main() {
  const arg = process.argv[2]
  if (!arg || process.argv.length !== 3) throw Error('Specify --empty or an offline snapshot path')
  const config = voteConfig({...process.env, NODE_ENV:'production'})
  const target = new PrismaClient({adapter:new PrismaLibSQL(config, {timestampFormat:'unixepoch-ms'})})
  let source
  try {
    if (arg !== '--empty') {
      if (!statSync(arg).isFile()) throw Error('Invalid snapshot')
      source = new PrismaClient({datasourceUrl:'file:' + resolve(arg)})
    }
    const counts = await initialize(target, source)
    console.log('Verified club, player, transfer rows', counts)
  } finally {
    await source?.$disconnect()
    await target.$disconnect()
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(() => {
    console.error('Setup failed. Check the snapshot, empty destination, credentials and schema before retrying.')
    process.exitCode = 1
  })
}
