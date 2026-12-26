'use client'

import { useEffect, useState } from 'react'
import { EPL_TEAMS } from '../lib/epl-teams'
import { publicMentions, watch, type Mention } from '../lib/match-watch'

export function MatchWatch() {
  const [home, setHome] = useState('ARS')
  const [away, setAway] = useState('MUN')
  const [active, setActive] = useState(false)
  const [feed, setFeed] = useState<{ tag: string; posts: Mention[]; checked: string } | null>(null)
  const [error, setError] = useState(false)
  const { tag, handles, league, posts, anchors, replies, reddit } = watch(home, away)
  useEffect(() => {
    setFeed(null)
    setError(false)
    if (!active) return
    let controller: AbortController | undefined
    let stopped = false
    async function refresh() {
      if (document.hidden) return
      controller = new AbortController()
      const timeout = setTimeout(() => controller?.abort(), 12000)
      try {
        const items = await publicMentions(tag, controller.signal)
        if (!stopped) {
          setFeed({ tag, posts: items, checked: new Date().toLocaleTimeString() })
          setError(false)
        }
      } catch {
        if (!stopped) {
          setFeed(null)
          setError(true)
        }
      } finally {
        clearTimeout(timeout)
      }
    }
    void refresh()
    const timer = setInterval(refresh, 300000)
    return () => { stopped = true; controller?.abort(); clearInterval(timer) }
  }, [active, tag])
  const current = feed?.tag === tag ? feed : null
  return (
    <section className="mb-6 space-y-3 rounded-xl border border-white/10 bg-white/5 p-4 text-sm">
      <h2 className="font-bold">Matchday watchlist · <span className="text-emerald-300">{tag}</span></h2>
      <div className="flex flex-wrap gap-2">
        {['Home', 'Away'].map((label, i) => (
          <label key={label} className="flex flex-col gap-1 text-xs">{label}
            <select className="rounded-lg bg-zinc-900 p-2 text-white" value={i ? away : home}
              onChange={e => (i ? setAway : setHome)(e.target.value)}>
              {EPL_TEAMS.map(t => <option key={t.code} value={t.code}
                disabled={t.code === (i ? home : away)}>{t.name}</option>)}
            </select>
          </label>
        ))}
        <button className="self-end rounded-lg bg-emerald-800 px-3 py-2 text-white"
          onClick={() => { setHome(away); setAway(home) }}>Swap sides</button>
      </div>
      <div className="flex flex-wrap gap-3 text-emerald-300">
        {handles.map(h => <a key={h} href={'https://x.com/' + h} target="_blank" rel="noreferrer">@{h}</a>)}
      </div>
      <div className="flex flex-wrap gap-3 underline">
        {Object.entries({ 'X posts': posts, '#PL · #PremierLeague · #FPL': league, 'Account posts': anchors, 'Fan replies': replies,
          'Reddit threads': reddit }).map(([label, url]) =>
          <a key={label} href={url} target="_blank" rel="noreferrer">{label} ↗</a>)}
      </div>
      <p className="text-xs text-white/70">X and Reddit open separately. Public Bluesky search checks tagged posts and replies from the last 24 hours every five minutes while this tab is visible. Review only. No impact on rankings.</p>
      <button className="rounded-lg border border-emerald-400/50 px-3 py-2" aria-pressed={active}
        onClick={() => setActive(!active)}>{active ? 'Stop' : 'Start'} Bluesky watch</button>
      <div aria-live="polite" className="text-xs text-white/80">
        {active && (error ? 'Public search unavailable. Retrying in five minutes.' : !current ? 'Checking…' :
          current.posts.length + ' unique posts and replies · Checked ' + current.checked)}
      </div>
      {active && current?.posts.map(item => <a key={item.url} href={item.url} target="_blank" rel="noreferrer"
        className="block break-words border-t border-white/10 pt-2">
        <span className="block text-xs text-emerald-300">{item.reply ? 'Reply' : 'Post'} · {item.cue} · {new Date(item.time).toLocaleString()} ↗</span>
        {item.text}
      </a>)}
    </section>
  )
}
