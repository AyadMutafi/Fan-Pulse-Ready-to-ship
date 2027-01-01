import { TrustLinks } from '@/components/TrustLinks'
import { configured, siteId } from '@/lib/visitor-events'

export const metadata={title:'Privacy and evidence | FanPulse'}

export default function Privacy(){
  return <main className="mx-auto max-w-2xl space-y-6 px-5 py-8 text-sm leading-relaxed [overflow-wrap:anywhere] [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_a]:underline">
    <a href="/" className="font-bold text-emerald-700 dark:text-emerald-300">← FanPulse</a>
    <h1 className="text-3xl font-black">Privacy</h1>
    <section>
      <h2>What happens when you vote?</h2>
      <p>We keep individual choices to count votes and prevent duplicates. Public meters show totals. Clearing your browser data does not delete a server vote.</p>
      <ul className="mt-3 list-disc space-y-3 pl-5">
        <li>Match and transfer report polls use a first-party cookie, <code>fp-poll</code> (30 days). The server stores the topic, choice, update time and a hash of the topic and cookie ID. Your browser saves the confirmed choice, time and tally under <code>fp:match:2026-27:…</code> or <code>fp:report:2026-27:…</code>. We ignore receipts after 21 days.</li>
        <li>Player voting uses <code>fp-player-ballot</code> (14 days). The server stores a fixture-specific hash of the cookie ID with the season, match, player, club and mood.</li>
        <li>Club votes use a random browser ID in <code>fan_session_id</code>. We send it to look up votes and save it with the club, score and optional reaction reason. Transfer saga votes also use that ID with a saga and choice. The browser remembers the choice under <code>transfer_vote_…</code>.</li>
      </ul>
    </section>
    <section>
      <h2>What stays on your device?</h2>
      <p>Your pinned club (<code>fp-club</code>) and personal Global Top 5 (<code>fanpulse:personal-awards:2026-27:v1</code>) use local storage. Local storage can remain until cleared or overwritten, even after a receipt expires. Server vote records have no scheduled deletion date.</p>
    </section>
    <section>
      <h2>Network information</h2>
      <p>Our voting endpoints use IP addresses for rate limits. The server holds IP-based keys in memory. The limit resets after its window, but keys can remain until the process restarts. These endpoints do not save your IP in vote records. Our hosting provider may keep request logs. External images and links can send your IP to their providers.</p>
    </section>
    <section>
      <h2>Cookieless analytics</h2>
      <p>{configured(siteId)?'Analytics is enabled.':'Analytics is off in this build.'} When enabled, FanPulse sends Umami Cloud counts of section views, confirmed meter votes, source clicks and section links used on arrival. Our relay sends only a site identifier, our hostname, an event name and a fixed category. It does not forward your IP, browser ID, vote choice, player name or the address you visited. Analytics sets no cookies and does not track you across sites. We respect Do Not Track. The <a href="https://docs.umami.is/docs/cloud/faq">Umami Hobby plan</a> retains analytics for six months.</p>
    </section>
    <section id="evidence" className="scroll-mt-6 rounded-2xl border bg-card p-4">
      <h2>How evidence works</h2>
      <p>We look for public reactions about individual players. Discovery links and linked X originals are separate samples. A club announcement or commentator’s post can start a discussion. We need the fan’s own reply to count their opinion.</p>
      <p className="mt-3">We check source links, timing and player attribution. Only reviewed X and Reddit evidence can support social ratings. A Top 5 needs five eligible players. A weekly XI also needs enough players in each position. Global Pulse uses its own seven-day sample. Your personal picks do not count toward it.</p>
      <p className="mt-3">The scan time and original-link counts can come from different passes. “Not yet scanned” means we have no recorded value for that field. A zero is a recorded count.</p>
    </section>
    <footer><TrustLinks/></footer>
  </main>
}
