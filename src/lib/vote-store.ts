import { PrismaClient } from '@prisma/client'
import { PrismaLibSQL } from '@prisma/adapter-libsql/web'
import { db } from '@/lib/db'
import { voteConfig } from './vote-config.ts'

let remote: PrismaClient | undefined

// The local database still holds fixtures and other reconstructible data.
// Never catch a remote failure and acknowledge a vote on local storage.
export function voteDb(): PrismaClient {
  if (remote) return remote
  const config = voteConfig(process.env)
  if (!config) return db
  remote = new PrismaClient({
    adapter: new PrismaLibSQL(config, { timestampFormat: 'unixepoch-ms' }),
    errorFormat: 'minimal',
  })
  return remote
}
