import { useCallback, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { weeklyPlayer } from '@/lib/weekly-ballot'
import type { Ballot } from '@/lib/player-ballot'
import type { TOTWPlayerData } from '@/lib/totw-view'
import { playerMoods } from '@/lib/fan-rating'

// Use only confirmed private responses already loaded in this browser.
// These values are never copied into the public XI or exported images.
export function useWeeklyVotes(week: number) {
  const client = useQueryClient()
  const cache = client.getQueryCache()
  const subscribe = useCallback((notify: () => void) => cache.subscribe(event => {
    if (event.query.queryKey[0] === 'player-ballot') notify()
  }), [cache])
  const snapshot = useCallback(() => cache.findAll({ queryKey: ['player-ballot'] })
    .map(q => q.queryHash + ':' + q.state.dataUpdateCount).join('|'), [cache])
  useSyncExternalStore(subscribe, snapshot, () => '')
  const current = client.getQueriesData<Ballot & { week: number }>({ queryKey: ['player-ballot'] })
  return (p: TOTWPlayerData) => {
    const rows = current.flatMap(([, ballot]) => {
      const row = ballot && weeklyPlayer(ballot, { name: p.playerName, club: p.teamCode, week })
      return row ? [row] : []
    })
    return rows.length === 1 ? playerMoods.find(m => m.label === rows[0].mine) : undefined
  }
}
