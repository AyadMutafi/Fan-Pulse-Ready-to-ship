'use client'

import { useLanguage } from '@/context/LanguageContext'
import { Home, Activity, Zap, ArrowLeftRight, Trophy, BarChart3 } from 'lucide-react'
import { TOKENS } from '@/lib/design-tokens'

export type TabId = 'home' | 'sentiments' | 'totw' | 'fpl' | 'transfers'

interface NavigationProps {
  activeTab: TabId
}

const tabs: { id: TabId; icon: typeof Home; labelKey: string; shortLabel: string; href: string }[] = [
  { id: 'home', icon: Home, labelKey: 'nav.home', shortLabel: 'Home', href: '#home' },
  {
    id: 'transfers',
    icon: ArrowLeftRight,
    labelKey: 'nav.transfers',
    shortLabel: 'Transfers',
    href: '#transfers',
  },
  {
    id: 'sentiments',
    icon: Activity,
    labelKey: 'nav.sentiments',
    shortLabel: 'Archive',
    href: '#sentiments',
  },
  { id: 'totw', icon: Trophy, labelKey: 'nav.totw', shortLabel: 'TOTW', href: '#totw' },
  { id: 'fpl', icon: BarChart3, labelKey: 'nav.fpl', shortLabel: 'FPL', href: '#fpl' },
]

export function tabForHash(hash: string): TabId {
  return tabs.find((tab) => tab.href === hash)?.id ?? 'home'
}

export default function Navigation({ activeTab }: NavigationProps) {
  const { t } = useLanguage()

  return (
    <>
      {/* ── Desktop: Top-bar nav ──────────────────────── */}
      <header className="hidden md:flex md:flex-col md:fixed md:inset-x-0 md:top-0 md:z-40 border-b bg-background">
        {/* Clean pitch line — 2px solid green, like a pitch marking */}
        <div style={{ height: '2px', background: TOKENS.pitch }} />

        {/* Nav bar */}
        <div className="flex items-center justify-between px-6 py-2.5">
          {/* Branding */}
          <div className="flex items-center gap-2.5">
            <div
              className="flex items-center justify-center size-8 rounded-lg shadow-sm"
              style={{ background: TOKENS.pitch }}
            >
              <Zap className="size-4 text-white fill-white" />
            </div>
            <h1 className="text-base font-black tracking-wide">
              <span className="text-foreground">FAN</span>
              <span style={{ color: TOKENS.pulse }}>PULSE</span>
            </h1>
          </div>

          {/* Nav items — horizontal tabs */}
          <nav role="navigation" aria-label="Main navigation" className="flex items-center gap-1">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id
              const Icon = tab.icon
              return (
                <a
                  key={tab.id}
                  href={tab.href}
                  aria-current={isActive ? 'page' : undefined}
                  className="relative flex items-center gap-1.5 px-2 lg:px-3 py-2 rounded-lg text-[12px] font-bold text-muted-foreground aria-[current=page]:text-emerald-800 dark:aria-[current=page]:text-emerald-300 aria-[current=page]:bg-emerald-500/10 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2"
                >
                  <Icon className="size-[15px]" />
                  <span>{tab.id === 'sentiments' ? 'Archive' : t(tab.labelKey)}</span>
                </a>
              )
            })}
          </nav>
        </div>
      </header>

      {/* ── Mobile: Bottom tab bar ──────────────────────────────────── */}
      <nav
        role="navigation"
        aria-label="Main navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 backdrop-blur-xl safe-area-bottom bg-background/95 border-t"
      >
        {/* Clean pitch line — 2px solid green */}
        <div style={{ height: '2px', background: TOKENS.pitch }} />

        <div className="flex items-center justify-around py-1 px-0.5 overflow-x-auto scrollbar-none">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <a
                key={tab.id}
                href={tab.href}
                aria-current={isActive ? 'page' : undefined}
                className="relative flex flex-col items-center gap-0.5 px-1.5 py-1.5 rounded-lg min-w-[44px] transition-colors shrink-0 text-muted-foreground aria-[current=page]:text-emerald-800 dark:aria-[current=page]:text-emerald-300"
              >
                <tab.icon className="size-5" aria-hidden />
                <span className={`text-[11px] ${isActive ? 'font-bold' : 'font-semibold'}`}>
                  {tab.shortLabel}
                </span>
                {isActive && (
                  <span
                    className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 h-0.5 w-4 rounded-full"
                    style={{ background: TOKENS.pitch }}
                  />
                )}
              </a>
            )
          })}
        </div>
      </nav>
    </>
  )
}
