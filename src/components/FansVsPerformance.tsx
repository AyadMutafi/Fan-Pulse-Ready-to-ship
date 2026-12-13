import Link from 'next/link'
import { publishedEplWeeks } from '@/lib/epl-weekly-editions'
import { playerMood } from '@/lib/totw-view'

export function FansVsPerformance() {
  const latest = [...publishedEplWeeks].sort((a, b) => b.matchweek - a.matchweek)
    .find(week => week.players.some(player => player.matchRating !== null))
  const comparisons = latest?.players.flatMap(player => {
    if (player.matchRating === null) return []
    return [{
      player,
      gap: player.sentiment - player.matchRating,
      mood: playerMood(player.sentiment / 100),
    }]
  }).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap)).slice(0, 3)
  return (
    <section className="rounded-2xl border bg-card p-5">
      <h2 className="text-xl font-bold tracking-tight">Fans vs Performance</h2>
      {latest && comparisons?.length ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground">Matchweek {latest.matchweek} · Fan sentiment compared with independent ratings, largest gaps first</p>
          <ul className="mt-3 divide-y">
            {comparisons.map(({ player, gap, mood }) => (
              <li key={player.playerId}>
                <a className="flex flex-wrap items-center gap-2 py-3 text-sm" href={player.evidenceUrl}>
                  <span role="img" aria-label={mood?.label}>{mood?.emoji}</span>
                  <strong className="underline">{player.name}</strong>
                  <span className="ml-auto">{gap > 0 ? 'Fans rated higher' : gap < 0 ? 'Fans rated lower' : 'Ratings matched'}</span>
                </a>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p className="my-2 text-sm text-muted-foreground">Awaiting enough fan reactions to compare with independent match ratings.</p>
          <Link className="text-sm font-semibold underline" href="/epl/standings/evidence">Explore matchweek evidence</Link>
        </>
      )}
    </section>
  )
}
