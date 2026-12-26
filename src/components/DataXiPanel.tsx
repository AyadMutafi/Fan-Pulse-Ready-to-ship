'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import ClubLogo from '@/components/common/ClubLogo'

// Data XI (beta) — ILP-selected research board. Separate from the fan Team
// of the Week: this board is chosen by exact search over the eight feasible
// formations, with full explanation disclosure in the details section.

type Side = 'best' | 'flop'

interface DataXiRow {
  playerId: string
  playerName: string
  teamCode: string
  position: string
  order: number
  score: number
  rating: number | null
  community: number
  coverage: 'rating+community' | 'community'
}

interface DataXI {
  side: Side
  formation: string
  total: number
  method: string
  proven: boolean
  players: DataXiRow[]
}

interface FormationTotal {
  label: string
  total: number | null
}

interface SwapRow {
  playerId: string
  playerName: string
  position: string
  challengerName: string
  margin: number
  capProtected: boolean
}

interface NearMissRow {
  playerId: string
  playerName: string
  position: string
  gap: number
  capBlocked: boolean
}

interface Explanation {
  weightRule: string
  formationTotals: FormationTotal[]
  counts: Record<string, number>
  clubCounts: { teamCode: string; count: number }[]
  poolSizes: Record<string, number>
  swaps: SwapRow[]
  fragile: SwapRow[]
  nearMisses: NearMissRow[]
  coverage: { ratingCommunity: number; communityOnly: number; total: number }
  method: string
  proven: boolean
}

interface DataXiResponse {
  dataXI: DataXI | null
  explanation: Explanation | null
  matchweek: number
  latestFanWeek?: number
  provisional?: boolean
  source?: 'locked' | 'provisional' | null
  reason?: string
  error?: string
}

const METHOD_LABEL: Record<string, string> = {
  exact: 'Proven optimal — dynamic programming across eight formations',
  bounded: 'Search budget reached — best board found, optimality not proven',
  heuristic: 'Feasibility fallback — deterministic greedy board, optimality not proven',
}

export function DataXiPanel({ matchweek }: { matchweek?: number | null }) {
  const [side, setSide] = useState<Side>('best')
  const weekParam =
    matchweek !== null && matchweek !== undefined && Number.isInteger(matchweek) && matchweek > 0
      ? `matchweek=${matchweek}`
      : 'latest=1'
  const query = useQuery<DataXiResponse>({
    queryKey: ['matchday', 'data-xi', side, weekParam],
    queryFn: async ({ signal }) => {
      const response = await fetch(`/api/epl/data-xi?${weekParam}&side=${side}`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
        cache: 'no-store',
      })
      if (!response.ok) throw new Error('Service unavailable')
      const data = (await response.json()) as DataXiResponse
      if (data.error) throw new Error(data.error)
      return data
    },
    staleTime: 300_000,
    retry: false,
  })

  const board = query.data?.dataXI ?? null
  const explanation = query.data?.explanation ?? null
  const responseWeek = query.data?.matchweek ?? 0

  return (
    <section aria-labelledby="data-xi-heading" className="rounded-2xl border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="data-xi-heading" className="text-xl font-extrabold tracking-tight">
          {side === 'best' ? 'Data XI' : 'Flop of the Week'}
        </h2>
        <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-300">
          Beta · research board
        </span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Research preview using verified reactions. Match minutes are unavailable in this snapshot, so the
        minutes rule is pending.
      </p>
      {board && (
        <p className="mt-1 text-xs text-muted-foreground">
          MW {responseWeek} · {board.formation} · board total {board.total.toFixed(1)} ·{' '}
          {query.data?.provisional ? 'provisional pool (freezes Day+1)' : 'locked pool'}
        </p>
      )}
      <div
        role="group"
        aria-label="Choose Data XI board"
        className="mt-3 grid grid-cols-2 rounded-xl bg-muted p-1 text-xs font-semibold"
      >
        <button
          aria-pressed={side === 'best'}
          onClick={() => setSide('best')}
          className="min-h-11 rounded-lg aria-pressed:bg-emerald-700 aria-pressed:text-white"
        >
          Best XI
        </button>
        <button
          aria-pressed={side === 'flop'}
          onClick={() => setSide('flop')}
          className="min-h-11 rounded-lg aria-pressed:bg-emerald-700 aria-pressed:text-white"
        >
          Flop of the Week
        </button>
      </div>

      {query.isError ? (
        <p role="status" className="mt-3 text-sm">
          Data XI temporarily unavailable.{' '}
          <button onClick={() => query.refetch()} className="min-h-11 min-w-11 font-bold underline">
            Retry
          </button>
        </p>
      ) : query.isPending ? (
        <p role="status" className="mt-3 py-4 text-center text-xs text-muted-foreground">
          Computing the optimal lineup…
        </p>
      ) : !board ? (
        <p
          role="status"
          className="mt-3 rounded-xl border bg-muted/30 px-3 py-4 text-center text-xs text-muted-foreground"
        >
          {query.data?.reason ??
            `No Data XI yet for MW ${responseWeek || '?'} — awaiting a verified matchweek pool.`}
        </p>
      ) : (
        <>
          <table className="mt-3 w-full table-fixed text-left text-sm">
            <caption className="pb-2 text-left text-xs text-muted-foreground">
              {side === 'best'
                ? 'Highest total score · maximum two per club'
                : 'Lowest individual composite in the verified pool'}
              {explanation && (explanation.method === 'exact' ? ' · proven optimal' : ' · see method note')}
            </caption>
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="w-10 py-2">
                  Pos
                </th>
                <th scope="col">Player</th>
                <th scope="col" className="w-16 text-right">
                  Score
                </th>
              </tr>
            </thead>
            <tbody>
              {board.players.map((player) => (
                <tr key={player.playerId} className="border-t">
                  <td className="py-2 text-xs font-bold text-muted-foreground">{player.position}</td>
                  <th scope="row" className="py-1 pr-1 font-semibold [overflow-wrap:anywhere]">
                    <span className="flex min-h-11 min-w-11 items-center">
                      <ClubLogo code={player.teamCode} size={26} />
                      <span className="ml-2">
                        {player.playerName}
                        <span
                          className="block text-xs font-normal text-muted-foreground"
                          title={
                            player.coverage === 'rating+community'
                              ? 'Rating, sentiment and evidence'
                              : 'No verified match rating this week — no rating · sentiment and evidence'
                          }
                        >
                          {player.teamCode} ·{' '}
                          {player.coverage === 'rating+community'
                            ? 'rating + sentiment + evidence'
                            : 'no rating · sentiment and evidence'}
                        </span>
                      </span>
                    </span>
                  </th>
                  <td className="text-right tabular-nums">{player.score.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {explanation &&
            (side === 'best' ? (
              <WhyThisXI explanation={explanation} formation={board.formation} />
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">
                {explanation.weightRule} Ties favour more reactions, then player ID.
              </p>
            ))}
        </>
      )}
    </section>
  )
}

function WhyThisXI({ explanation, formation }: { explanation: Explanation; formation: string }) {
  return (
    <details className="mt-3 border-t pt-2 text-sm">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">Why this XI was picked</summary>
      <div className="space-y-3 text-xs text-muted-foreground">
        <p>{explanation.weightRule}</p>
        <p>
          Constraint log: {explanation.counts.GK ?? 0} GK · {explanation.counts.DF ?? 0} DF ·{' '}
          {explanation.counts.MF ?? 0} MF · {explanation.counts.FW ?? 0} FW, from a pool of{' '}
          {explanation.poolSizes.GK ?? 0} GK, {explanation.poolSizes.DF ?? 0} DF,{' '}
          {explanation.poolSizes.MF ?? 0} MF, {explanation.poolSizes.FW ?? 0} FW. Most represented clubs:{' '}
          {explanation.clubCounts
            .slice(0, 3)
            .map((club) => `${club.teamCode} (${club.count})`)
            .join(', ') || 'none'}
          .
          {explanation.coverage.communityOnly > 0 &&
            ` ${explanation.coverage.communityOnly} of ${explanation.coverage.total} picks lack a verified match rating and use sentiment and evidence.`}
        </p>
        <div>
          <p className="mb-1 font-semibold text-foreground">Formation sensitivity — board total per shape</p>
          <ul className="grid grid-cols-2 gap-1 sm:grid-cols-4">
            {explanation.formationTotals.map((total) => (
              <li
                key={total.label}
                className={
                  total.label === formation
                    ? 'rounded-lg bg-emerald-500/10 px-2 py-1 font-semibold text-foreground'
                    : 'rounded-lg bg-muted/40 px-2 py-1'
                }
              >
                {total.label}: {total.total === null ? '—' : total.total.toFixed(1)}
              </li>
            ))}
          </ul>
        </div>
        {explanation.swaps.length > 0 && (
          <div>
            <p className="mb-1 font-semibold text-foreground">Closest calls — margin to the nearest rival</p>
            <ul className="space-y-1">
              {explanation.swaps.slice(0, 5).map((row) => (
                <li key={row.playerId}>
                  {row.playerName} ({row.position}) —{' '}
                  {row.capProtected
                    ? `held only by the club limit over ${row.challengerName}`
                    : `held by +${row.margin.toFixed(1)} over ${row.challengerName}`}
                </li>
              ))}
            </ul>
          </div>
        )}
        {explanation.fragile.length > 0 && (
          <p>
            Razor-thin: {explanation.fragile.map((row) => row.playerName).join(', ')} — the nearest feasible
            swap is within 1.5 points.
          </p>
        )}
        {explanation.nearMisses.length > 0 && (
          <div>
            <p className="mb-1 font-semibold text-foreground">Near misses</p>
            <ul className="space-y-1">
              {explanation.nearMisses.map((row) => (
                <li key={row.playerId}>
                  {row.playerName} ({row.position}) —{' '}
                  {row.capBlocked
                    ? 'blocked by the club limit'
                    : `missed the last spot by ${Math.abs(row.gap).toFixed(1)}`}
                </li>
              ))}
            </ul>
          </div>
        )}
        <p>
          Method: {METHOD_LABEL[explanation.method] ?? explanation.method}. This beta board is computed
          read-only from the selected matchweek evidence and never alters the fan Team of the Week, the Fans’
          Choice Top 5 or any other board.
        </p>
      </div>
    </details>
  )
}
