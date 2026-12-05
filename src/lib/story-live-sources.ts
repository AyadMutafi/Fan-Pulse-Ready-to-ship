export interface LiveStorySignal {
  id: string
  kind: 'player' | 'curated-link' | 'feed-post'
  title: string
  detail: string
  sourceUrl: string
  sourceLabel: string
  fetchedAt: string
}

/** Legacy player/feed rows lack reconciled A1 evidence. */
export async function fetchLiveStorySignals(): Promise<LiveStorySignal[]> {
  return []
}
