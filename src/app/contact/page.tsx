import { TrustLinks } from '@/components/TrustLinks'

export const metadata={title:'Contact | FanPulse'}
const address=process.env.FANPULSE_CONTACT_EMAIL?.trim()

export default function Contact(){
  return <main className="mx-auto max-w-lg space-y-6 px-5 py-8">
    <a href="/" className="text-sm font-bold text-emerald-700 underline dark:text-emerald-300">← FanPulse</a>
    <h1 className="text-3xl font-black">Contact</h1>
    <section className="space-y-4 rounded-2xl border bg-card p-5 text-sm leading-relaxed">
      <h2 className="text-lg font-bold">Report a problem or ask about privacy</h2>
      {address && /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(address)
        ? <a className="inline-flex min-h-11 max-w-full items-center break-all font-bold underline" href={'mailto:'+address}>{address}</a>
        : <p>Our public contact address is coming soon.</p>}
      <p>For a correction, include the matchweek and the public source link. Please leave out passwords, cookies and private messages.</p>
      <a className="inline-flex min-h-11 items-center underline" href="/privacy#evidence">How evidence works</a>
    </section>
    <footer><TrustLinks/></footer>
  </main>
}
