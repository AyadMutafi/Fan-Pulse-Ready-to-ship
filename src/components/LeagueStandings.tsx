'use client'

import ClubLogo from '@/components/common/ClubLogo'
import { fanMood } from '@/lib/fan-mood'
import { revealedVote, type Votes } from '@/lib/matchday'
import type { LeagueTable } from '@/lib/epl-table'
import { useState } from 'react'

const formColors = {
  W: 'bg-emerald-700',
  D: 'bg-slate-600',
  L: 'bg-rose-700',
}

export function LeagueStandings({ table, votes }: { table: LeagueTable; votes?: Votes }) {
  const [expanded, setExpanded] = useState(false)
  if (!table) return <p className="text-sm text-muted-foreground">Premier League standings temporarily unavailable.</p>
  const rows = expanded ? table.rows : table.rows.slice(0, 5)
  const visibleCodes = new Set(rows.map(row => row.code))
  const hiddenMyVotes = !expanded
    ? (votes?.myVotes ?? []).filter(v => !visibleCodes.has(v.teamCode) && table.rows.some(r => r.code === v.teamCode))
    : []
  return (
    <section aria-labelledby="league-heading">
      <h2 id="league-heading" className="text-xl font-bold tracking-tight">Premier League standings</h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Based on match results{table.provisional && ' including provisional scores'}. Vote for a club to reveal its fan mood.
      </p>
      <div className="mt-3 rounded-2xl border bg-card px-2 sm:px-5">
        <table className="w-full text-center text-xs sm:text-sm tabular-nums">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-3">Pos</th><th className="text-left">Club</th>
              <th title="Played">P</th><th title="Goal difference">GD</th><th>Pts</th>
              <th className="hidden sm:table-cell">Last five</th><th>Mood</th>
            </tr>
          </thead>
          <tbody>{rows.map(row => {
            const vote = revealedVote(votes, row.code)
            const mood = vote && fanMood(vote.score)
            const myVote = votes?.myVotes.find(v => v.teamCode === row.code)
            return (
              <tr key={row.code} className="border-t">
                <td>{row.rank}</td>
                <th scope="row" className="py-3 text-left">
                  <div className="flex items-center gap-1.5">
                    <ClubLogo code={row.code} name={row.name} size={22} />
                    <span className="sm:hidden">{row.code}</span><span className="hidden sm:inline">{row.name}</span>
                  </div>
                  <span className="sm:hidden block mt-1 tracking-widest text-muted-foreground">{row.form.join('')}</span>
                </th>
                <td>{row.played}</td>
                <td>{row.difference > 0 ? '+' : ''}{row.difference}</td>
                <td className="font-bold">{row.points}</td>
                <td className="hidden sm:table-cell">
                  <div className="flex justify-center gap-1">{row.form.map((result, i) => (
                    <span key={i} className={`rounded px-1.5 py-0.5 text-xs font-medium text-white ${formColors[result as keyof typeof formColors]}`}>{result}</span>
                  ))}</div>
                </td>
                <td>{mood && vote ? (
                  <span
                    role="img"
                    className={`inline-grid place-items-center size-8 rounded-full text-xl ${myVote ? 'ring-2 ring-emerald-500/60 bg-emerald-500/10' : ''}`}
                    aria-label={`${mood.label}, ${vote.count} ${vote.count === 1 ? 'vote' : 'votes'}${myVote ? ', includes your vote' : ''}`}
                    title={`${mood.label} · ${vote.count} ${vote.count === 1 ? 'vote' : 'votes'}${myVote ? ' (you voted)' : ''}`}
                  >
                    {mood.emoji}
                  </span>
                ) : <span title="Vote to reveal" aria-label="Vote to reveal">—</span>}</td>
              </tr>
            )
          })}</tbody>
        </table>
        {hiddenMyVotes.length > 0 && (
          <p className="border-t py-2 text-center text-xs text-emerald-800 dark:text-emerald-300">
            Your vote for {hiddenMyVotes.map(v => v.teamCode).join(', ')} is live in the full table.
          </p>
        )}
        <button className="w-full border-t py-3 text-sm font-semibold text-emerald-800 dark:text-emerald-300" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show top five' : 'View full table'}
        </button>
      </div>
    </section>
  )
}
