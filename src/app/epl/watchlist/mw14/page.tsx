import type { Metadata } from 'next'
import Link from 'next/link'
import watchlist from '@/lib/epl-watchlist-mw14.json'
import ClubLogo from '@/components/common/ClubLogo'

export const metadata: Metadata = {
  title: 'EPL pilot watchlist · Matchweek 14',
  description: 'Five independent Premier League player ratings and their linked fan reactions through 7 December 2026.',
}

export default function WatchlistPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-8 sm:px-6">
      <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold underline">← Back to Matchday</Link>
      <header>
        <p className="text-sm font-semibold text-muted-foreground">Premier League 2026/27 · Matchweeks 1–14</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">EPL pilot watchlist</h1>
        <p className="mt-2">Five players ordered by their average FotMob rating through <time dateTime="2026-12-07">7 December 2026</time>.</p>
      </header>
      <div className="rounded-xl border bg-muted/40 p-4">
        <p className="font-semibold">Fans’ Choice · Awaiting enough fan reactions</p>
        <p className="mt-1 text-sm text-muted-foreground">
          The sample covers one or two fixtures per player. The planned FanPulse score combines 70% fan sentiment and 30% independent match ratings once coverage is sufficient.
        </p>
      </div>
      {watchlist.map(player => {
        const count = player.fixtures.reduce((total, fixture) => total + fixture.reactions.length, 0)
        return (
          <article key={player.slug} id={player.slug} aria-labelledby={`name-${player.slug}`} className="scroll-mt-4 rounded-2xl border bg-card p-5">
            <header className="flex items-center gap-3">
              <span aria-hidden="true"><ClubLogo code={player.clubCode} name={player.club} size={32} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-muted-foreground">{player.club}</p>
                <h2 id={`name-${player.slug}`} className="text-xl font-bold">{player.name}</h2>
              </div>
              <strong className="text-2xl tabular-nums">{player.rating.toFixed(2)}<span className="text-xs font-normal">/10</span></strong>
            </header>
            <p className="mt-2 text-sm text-muted-foreground">FotMob average · {player.appearances} of 14 league matches played</p>
            <p className="mt-3 text-sm">{player.summary}</p>
            <details className="mt-2">
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
                {count} linked X reactions · {player.fixtures.length} {player.fixtures.length === 1 ? 'fixture' : 'fixtures'}
              </summary>
              {player.fixtures.map(fixture => (
                <section key={fixture.date} className="mb-3 rounded-lg bg-muted/40 p-3">
                  <h3 className="font-semibold">{fixture.opponent}</h3>
                  <time dateTime={fixture.date} className="text-xs text-muted-foreground">{fixture.date}</time>
                  <ul className="mt-1 divide-y">
                    {fixture.reactions.map(post => (
                      <li key={post.url} className="flex flex-wrap items-baseline justify-between gap-x-2 py-1 text-sm">
                        <a href={post.url} className="break-all py-1 underline">@{new URL(post.url).pathname.split('/')[1]}</a>
                        <span className="text-xs text-muted-foreground"><time dateTime={post.date}>{post.date}</time> · {post.label}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </details>
            <a href={player.ratingUrl} className="text-sm underline">Player ratings on FotMob</a>
          </article>
        )
      })}
      <section className="space-y-2 text-sm text-muted-foreground">
        <h2 className="text-lg font-semibold text-foreground">About the evidence</h2>
        <p>Ratings cover Premier League appearances through the cutoff. FotMob’s live profiles may include later matches.</p>
        <p>This pilot covers the season through Matchweek 14. Future weekly editions are planned for Saturdays at 09:00 UK time.</p>
        <p>Each reaction links to an individual X post. The labels describe that post. Goal celebrations can be positive, and mixed reactions can include qualified praise or criticism. Highlight clips and mistake compilations attract different replies.</p>
        <p>Additional reactions reported against Coventry for Haaland and Ipswich for Fernandes are outside the linked counts.</p>
        <p className="flex flex-wrap gap-x-4 gap-y-2 underline">
          <a href="https://www.fotmob.com/en-GB/leagues/47/stats/season/36781/players/rating/premier-league">League ratings</a>
          <a href="https://dujseks5cqq0r.cloudfront.net/football/news-so-tiring-man-fans-claim-erling-haaland-refuses-score-goals-manchester-city-teammate-s-passes-1-0-win-vs-coventry">Haaland against Coventry</a>
          <a href="https://dujseks5cqq0r.cloudfront.net/football/news-we-calling-guy-finished-last-week-fans-apologize-manchester-united-star-stunning-showing-5-2-ipswich-win">Fernandes against Ipswich</a>
        </p>
      </section>
    </main>
  )
}
