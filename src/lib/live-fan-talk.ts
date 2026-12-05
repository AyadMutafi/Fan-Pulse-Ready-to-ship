import type { PrismaClient } from '@prisma/client'
export interface FetchLiveFanTalkResult {
  /** ID of the FeedMonitor that owns the saved posts (created or reused). */
  monitorId: string
  /** Number of NEW posts persisted to the DB by this call. */
  newPosts: number
  /** Number of posts that were skipped because their URL already existed. */
  skippedDuplicates: number
  /** Number of scraped results rejected (block message, fake author, etc). */
  rejected: number
  /** Human-readable error if the SDK was unavailable or all calls failed. */
  error?: string
  /** How long the fetch took, in milliseconds. */
  durationMs: number
}
export function isFakeAuthor(author: string | null | undefined) {
  return !author?.trim()
}
export async function fetchLiveFanTalk(
  _database: PrismaClient,
  _teamCodes: string[],
  _options?: { matchId?: string },
): Promise<FetchLiveFanTalkResult> {
  return {
    monitorId: '',
    newPosts: 0,
    skippedDuplicates: 0,
    rejected: 0,
    durationMs: 0,
    error: 'Awaiting verified originals and target-specific A1 classifications',
  }
}
