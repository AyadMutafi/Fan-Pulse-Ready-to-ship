import watchlistMw14 from './epl-watchlist-mw14.json' with { type: 'json' }
import archiveMw1To15 from './epl-social-archive-mw1-15.json' with { type: 'json' }

// Evidence archive types shared by the Top 5 join (pilot-assessments) and the
// pages that render the linked posts. Reactions must be real, verifiable post
// URLs reviewed at ingest — author, date, player and fixture must match.
export interface ArchiveReaction {
  url: string
  date: string
  label: string
}

export interface ArchiveFixture {
  opponent: string
  date: string
  reactions: ArchiveReaction[]
}

export interface ArchiveEntry {
  name: string
  slug: string
  club: string
  clubCode: string
  rating: number
  appearances: number
  ratingUrl: string
  summary: string
  fixtures: ArchiveFixture[]
}

export const eplWatchlistMw14 = watchlistMw14 as ArchiveEntry[]
export const eplSocialArchiveMw1To15 = archiveMw1To15 as ArchiveEntry[]

/**
 * Merge evidence archives by player identity (name + club) so a player's
 * linked posts can span files. Fixtures join on date + opponent and reactions
 * dedupe on URL, so adding a file never double-counts a post.
 */
export function mergeArchives(...archives: ArchiveEntry[][]): ArchiveEntry[] {
  const byPlayer = new Map<string, ArchiveEntry>()
  for (const archive of archives) {
    for (const entry of archive) {
      const key = `${entry.name}|${entry.club}`
      const existing = byPlayer.get(key)
      if (!existing) {
        byPlayer.set(key, {
          ...entry,
          fixtures: entry.fixtures.map(fixture => ({ ...fixture, reactions: [...fixture.reactions] })),
        })
        continue
      }
      for (const fixture of entry.fixtures) {
        const target = existing.fixtures.find(
          f => f.date === fixture.date && f.opponent === fixture.opponent,
        )
        if (!target) {
          existing.fixtures.push({ ...fixture, reactions: [...fixture.reactions] })
          continue
        }
        for (const reaction of fixture.reactions) {
          if (!target.reactions.some(r => r.url === reaction.url)) target.reactions.push(reaction)
        }
      }
    }
  }
  return [...byPlayer.values()]
}

/** Watchlist sample plus the backfilled MW 1–15 social archive, merged. */
export const eplSocialArchive = mergeArchives(watchlistMw14, archiveMw1To15)
