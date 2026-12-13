'use client'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'

// Direct sponsor links only. Each optional build variable is "label|https://...".
const campaigns = {
  results: process.env.NEXT_PUBLIC_FP_AD_RESULTS,
  standings: process.env.NEXT_PUBLIC_FP_AD_STANDINGS,
  mobile: process.env.NEXT_PUBLIC_FP_AD_MOBILE,
}

export function MatchdaySponsor({ slot }: { slot: keyof typeof campaigns }) {
  const mobile = slot === 'mobile'
  const [visible, setVisible] = useState(!mobile)
  const [dismissed, setDismissed] = useState(false)
  const campaign = campaigns[slot]
  useEffect(() => {
    if (!mobile || !campaign || dismissed) return
    try {
      if (sessionStorage.getItem('fp-hide-sponsor')) return
    } catch { /* Storage is optional. */ }
    const onScroll = () => setVisible(window.scrollY > window.innerHeight)
    onScroll()
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [campaign, mobile, dismissed])

  if (!campaign || !visible || dismissed) return null
  const [label, href] = campaign.split('|').map(value => value.trim())
  if (!label || !href || !URL.canParse(href) || new URL(href).protocol !== 'https:') return null

  function dismiss() {
    setDismissed(true)
    try { sessionStorage.setItem('fp-hide-sponsor', '1') } catch { /* Keep hidden in memory. */ }
  }
  return (
    <aside aria-label="Advertisement" className={mobile
      ? 'md:hidden fixed inset-x-2 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30'
      : 'col-span-full'}>
      <div className="flex items-center gap-3 rounded-xl border bg-card px-3 text-sm">
        <span className="text-xs text-muted-foreground">Advertisement</span>
        <a className="min-w-0 flex-1 truncate py-4 font-semibold underline" href={href} rel="sponsored noopener noreferrer" target="_blank">{label}</a>
        {mobile && <button aria-label="Dismiss advertisement" className="min-h-11 min-w-11" onClick={dismiss}><X className="mx-auto size-4" /></button>}
      </div>
    </aside>
  )
}
