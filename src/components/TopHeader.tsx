'use client'

import { useTheme } from 'next-themes'
import { Moon, Sun, Zap } from 'lucide-react'

export default function TopHeader({ children }: { children: React.ReactNode }) {
  const { resolvedTheme, setTheme } = useTheme()
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div className="max-w-5xl mx-auto flex items-center justify-between gap-3 px-4 py-1.5 md:py-2.5">
        <a href="#home" aria-label="Fan Pulse home" className="inline-flex min-h-11 items-center gap-2">
          <span className="bg-emerald-700 dark:bg-emerald-400 text-white dark:text-emerald-950 rounded-xl size-8 grid place-items-center">
            <Zap className="size-5 fill-current" aria-hidden />
          </span>
          <span className="text-xl font-black tracking-tight">
            Fan<span className="text-emerald-700 dark:text-emerald-400">Pulse</span>
          </span>
        </a>
        {children}
        <button
          onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
          aria-label="Toggle dark mode"
          className="size-11 shrink-0 grid place-items-center rounded-full hover:bg-accent active:bg-accent"
        >
          <Sun className="hidden dark:block size-5" />
          <Moon className="dark:hidden size-5" />
        </button>
      </div>
    </header>
  )
}
