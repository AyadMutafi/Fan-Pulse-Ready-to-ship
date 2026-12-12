'use client'

import { useTheme } from 'next-themes'
import { Sun, Moon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { TabId } from '@/components/Navigation'

interface TopHeaderProps {
  activeTab: TabId
}

const tabTitles: Record<TabId, string> = {
  home: 'Matchday',
  sentiments: 'Player archive',
  totw: 'Team of the Week',
  fpl: 'Fantasy',
  transfers: 'Transfer Pulse',
}

export default function TopHeader({ activeTab }: TopHeaderProps) {
  const { resolvedTheme: theme, setTheme } = useTheme()

  return (
    <header className="sticky top-0 z-30 w-full border-b bg-background/95 backdrop-blur-xl md:top-[58px]">
      <div className="flex h-11 items-center justify-between px-4 md:px-6">
        <h2 className="text-sm font-semibold text-[#1A1B1E] dark:text-[#F3F4F6]">
          <span className="md:hidden font-black mr-2">Fan Pulse</span>
          {tabTitles[activeTab]}
        </h2>

        {/* Right actions */}
        <div className="flex items-center gap-1">
          {/* Theme Toggle — Sun/Moon */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label="Toggle dark mode"
            className="size-10 text-[#6B7280] hover:text-[#00A862] dark:text-gray-400 dark:hover:text-[#00C773]"
          >
            <Sun className="hidden dark:block size-4" />
            <Moon className="dark:hidden size-4" />
          </Button>
        </div>
      </div>
    </header>
  )
}
