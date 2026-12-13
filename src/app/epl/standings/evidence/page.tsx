import Link from 'next/link'
import ratings from '@/lib/epl-match-ratings-mw15.json'
import archive from '@/lib/epl-watchlist-mw14.json'

export const metadata = { title: 'EPL standings evidence | FanPulse' }

export default function StandingsEvidence() {
  const appearances = ratings.players.reduce((count, player) => count + player.matches.length, 0)
  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link className="text-sm underline" href="/">Back to Matchday</Link>
      <header>
        <p className="text-sm text-muted-foreground">Premier League · {ratings.season} · pilot</p>
        <h1 className="mt-1 text-3xl font-bold">EPL standings evidence</h1>
        <p className="mt-2">Matchweeks 1–{ratings.throughMatchweek} · checked <time dateTime={ratings.checkedOn}>{ratings.checkedOn}</time>. Matchweek {ratings.throughMatchweek} was in progress.</p>
      </header>
      <p>FotMob published independent ratings for {appearances} appearances by these {ratings.players.length} players. Open a player to see the fixture behind each rating.</p>
      <p>Each assessed week combines fan sentiment (70%) with an independent match rating (30%). A player-week needs at least 20 eligible posts, 10 authors and 75% of scheduled collection windows completed. Linked reactions below are research samples awaiting assessment.</p>
      <p className="flex flex-wrap gap-4 text-sm"><a className="underline" href={ratings.fixtureSource}>FotMob season fixtures</a><Link className="underline" href="/epl/watchlist/mw14">Read the linked fan reactions</Link></p>
      <section aria-label="Players in alphabetical order" className="divide-y">
        {ratings.players.map(player => {
          const sample = archive.find(entry => entry.name === player.name)
          return (
            <details key={player.playerId} className="py-2">
              <summary className="cursor-pointer py-2 font-semibold">{player.name} <span className="text-xs font-normal">{player.club} · {player.matches.length} rated appearances</span></summary>
              <a className="text-sm underline" href={player.source}>FotMob player record</a>
              <table className="mt-3 w-full text-left text-sm">
                <caption className="sr-only">Rated fixtures and archived fan reactions for {player.name}</caption>
                <thead><tr><th scope="col">MW</th><th scope="col">Rated fixture</th><th scope="col">Fan evidence</th></tr></thead>
                <tbody>{player.matches.map(match => {
                  const fixture = sample?.fixtures.find(entry => entry.date === match.date && entry.opponent.split(' · ')[0] === match.opponent)
                  return (
                    <tr key={match.url} className="border-t align-top">
                      <td className="py-2">{match.week}</td>
                      <td className="py-2"><a href={match.url} className="underline">{match.opponent}</a><time dateTime={match.date} className="block text-xs text-muted-foreground">{match.date}</time></td>
                      <td className="py-2">{fixture && sample ? <Link className="underline" href={`/epl/watchlist/mw14#${sample.slug}`}>{fixture.reactions.length} linked</Link> : 'Awaiting reactions'}</td>
                    </tr>
                  )
                })}</tbody>
              </table>
            </details>
          )
        })}
      </section>
    </main>
  )
}
