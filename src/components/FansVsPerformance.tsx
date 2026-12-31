import {highlights} from '@/lib/density'
import { reviewedDiscussions } from '@/lib/epl-discussions'
import { publishedEplWeeks } from '@/lib/epl-weekly-editions'
import { playerMood } from '@/lib/totw-view'

export function FansVsPerformance() {
  const latest = [...publishedEplWeeks].sort((a, b) => b.matchweek - a.matchweek)
    .find(week => week.players.some(player => player.matchRating !== null && player.playerPosts >= 2 && player.sentiment !== null))
  const comparisons = latest?.players.flatMap(player => {
    if (player.matchRating === null || player.playerPosts < 2 || player.sentiment === null) return []
    return [{
      player,
      gap: player.sentiment - player.matchRating,
      mood: playerMood(player.sentiment / 100),
    }]
  }).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap)).slice(0, 3)
  if (!latest || !comparisons?.length) {
    const {threads,archived} = highlights(reviewedDiscussions(), Date.now())
    if (!threads.length) return null
    return (
      <section className="rounded-2xl border bg-card p-5">
        <h2 className="text-xl font-bold tracking-tight">From the stands</h2>
        <p className="mt-1 text-sm text-muted-foreground">{archived?'Archive · Earlier match discussions':'This week’s match discussions'}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {threads.map(({ home, away, date, summary, source, url }) => (
            <article key={url} className="flex flex-col rounded-xl border bg-muted/40 px-4 pt-4 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-bold">{home} v {away}</h3>
                <time className="text-xs text-muted-foreground" dateTime={date}>
                  {new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}
                </time>
              </div>
              <p className="my-2 leading-relaxed">{summary}</p>
              <a className="mt-auto inline-flex min-h-11 items-center font-semibold underline" href={url} target="_blank" rel="noopener noreferrer">Read on {source}</a>
            </article>
          ))}
        </div>
      </section>
    )
  }
  return (
    <section className="rounded-2xl border bg-card p-5">
      <h2 className="text-xl font-bold tracking-tight">Fans vs Performance</h2>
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
    </section>
  )
}
