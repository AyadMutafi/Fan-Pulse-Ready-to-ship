'use client'

import { useTheme } from 'next-themes'
import { useLanguage } from '@/context/LanguageContext'
import { Globe, Moon, Sun, Zap } from 'lucide-react'

export default function TopHeader({ children, weekly }: { children: React.ReactNode; weekly?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme()
  const { lang, setLang } = useLanguage()
  if (weekly)
    return (
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4 py-1.5">
          <a
            href="#home"
            aria-label="FanPulse home"
            className="inline-flex min-h-11 items-center gap-1 text-base font-black italic tracking-tight"
          >
            <Zap aria-hidden className="size-5 fill-violet-200 text-violet-600 dark:text-violet-400" />
            FANPULSE
          </a>
          <span className="ml-auto rounded-full bg-amber-300 px-2 text-[10px] font-black tracking-wide text-amber-950">
            PRO
          </span>
          <button
            className="grid size-11 place-items-center rounded-full hover:bg-muted"
            aria-label="Toggle dark mode"
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
          >
            <Moon className="size-4 dark:hidden" />
            <Sun className="hidden size-4 dark:block" />
          </button>
          <label className="flex min-h-11 items-center gap-1 text-xs font-bold">
            <Globe aria-hidden className="size-4" />
            <select
              className="bg-background"
              aria-label="Language"
              value={lang}
              onChange={(e) => setLang(e.target.value as typeof lang)}
            >
              <option value="EN">EN</option>
            </select>
          </label>
        </div>
        <div className="mx-auto hidden w-fit md:block">{children}</div>
      </header>
    )
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div className="max-w-5xl mx-auto flex items-center justify-between gap-3 px-4 py-1.5 md:py-2.5">
        <a href="#home" aria-label="FanPulse home" className="inline-flex min-h-11 items-center gap-2">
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
