'use client'

import { useLanguage } from '@/context/LanguageContext'
import { Home, Archive, ArrowLeftRight, Trophy, BarChart3 } from 'lucide-react'
import TopHeader from './TopHeader'

export type TabId = 'home' | 'sentiments' | 'totw' | 'fpl' | 'transfers'

interface NavigationProps {
  activeTab: TabId
}

const tabs: {
  id: TabId
  icon: typeof Home
  labelKey: string
  shortLabel: string
  desktopLabel?: string
  href: string
}[] = [
  { id: 'home', icon: Home, labelKey: 'nav.home', shortLabel: 'Home', href: '#home' },
  {
    id: 'transfers',
    icon: ArrowLeftRight,
    labelKey: 'nav.transfers',
    shortLabel: 'Transfers',
    href: '#transfers',
  },
  { id: 'totw', icon: Trophy, labelKey: 'nav.totw', shortLabel: 'TOTW', href: '#totw' },
  { id: 'fpl', icon: BarChart3, labelKey: 'nav.fpl', shortLabel: 'Fantasy', href: '#fpl' },
  {
    id: 'sentiments',
    icon: Archive,
    labelKey: 'nav.sentiments',
    shortLabel: 'WC26',
    desktopLabel: 'WC26 Archive',
    href: '#sentiments',
  },
]

export function tabForHash(hash: string): TabId {
  return tabs.find((tab) => tab.href === hash)?.id ?? 'home'
}

export default function Navigation({ activeTab }: NavigationProps) {
  const { t } = useLanguage()

  const links = tabs.map(({ id, href, icon: Icon, shortLabel, desktopLabel, labelKey }) => {
    const mobileLabel = id === 'fpl' ? t(labelKey) : shortLabel
    const fullLabel = id === 'fpl' ? t(labelKey) : (desktopLabel ?? shortLabel)
    return (
      <a
        key={id}
        href={href}
        aria-current={activeTab === id ? 'page' : undefined}
        aria-label={fullLabel !== mobileLabel ? fullLabel : undefined}
        onClick={() => {
          if (activeTab === id) window.scrollTo(0, 0)
        }}
        className="flex min-h-11 items-center justify-center flex-col gap-1 rounded-xl py-1.5 text-slate-600 dark:text-slate-300 font-semibold text-[11px] md:flex-row md:text-sm md:px-1 lg:px-3 lg:gap-2 hover:bg-muted active:bg-accent aria-[current=page]:bg-emerald-500/10 aria-[current=page]:text-emerald-800 dark:aria-[current=page]:text-emerald-300"
      >
        <Icon className="size-5 md:hidden lg:block lg:size-4" aria-hidden />
        <span className="md:hidden">{mobileLabel}</span>
        <span className="hidden md:inline">{fullLabel}</span>
      </a>
    )
  })
  return (
    <>
      <TopHeader>
        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1">
          {links}
        </nav>
      </TopHeader>
      <nav
        aria-label="Main navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 safe-area-bottom border-t bg-background"
      >
        <div className="grid grid-cols-5 px-1 py-1.5">{links}</div>
      </nav>
    </>
  )
}
