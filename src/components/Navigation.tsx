'use client'

import { useLayoutEffect, useState } from 'react'
import { Home, ArrowLeftRight, HeartPulse, Trophy, BarChart3 } from 'lucide-react'
import TopHeader from './TopHeader'

const links = [
  { id: 'home', icon: Home, label: 'Home' },
  { id: 'transfers', icon: ArrowLeftRight, label: 'Transfers' },
  { id: 'sentiments', icon: HeartPulse, label: 'Sentiments' },
  { id: 'totw', icon: Trophy, label: 'TOTW' },
  { id: 'fpl', icon: BarChart3, label: 'Fantasy' },
] as const

export type TabId = typeof links[number]['id']

export default function Navigation() {
  const [active, setActive] = useState<TabId>('home')
  useLayoutEffect(() => {
    const sections = links.map(({id}) => ({id, node: document.getElementById(id)}))
    let target: HTMLElement | null = null
    function sync() {
      const current = sections.filter(s => s.node && s.node.getBoundingClientRect().top <= 105).pop()
      setActive(current?.id ?? 'home')
    }
    function release() { target = null }
    function align() {
      // ResizeObserver already runs before paint. Deferring another frame
      // would briefly show an unrelated section as the earlier cards grow.
      target?.scrollIntoView({block:'start',behavior:'instant'})
      sync()
    }
    function navigate() {
      const hash = location.hash.slice(1)
      target = document.getElementById(hash === 'global-pulse' ? 'sentiments' : hash)
      align()
    }
    // Keep a deep link aligned as fixtures and cards above it finish loading.
    // The first user scroll or interaction gives control back to the visitor.
    const resize = new ResizeObserver(align)
    sections.forEach(({node}) => { if (node) resize.observe(node) })
    const inputs = ['wheel','touchstart','pointerdown','keydown']
    inputs.forEach(event => window.addEventListener(event, release, {passive:true}))
    window.addEventListener('hashchange', navigate)
    window.addEventListener('scroll', sync, {passive:true})
    navigate()
    return () => {
      resize.disconnect()
      inputs.forEach(event => window.removeEventListener(event, release))
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('scroll', sync)
    }
  }, [])

  return (
    <TopHeader>
      <nav aria-label="Main navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-background py-1 safe-area-bottom md:static md:flex md:items-center md:gap-1 md:border-0 md:py-0">
        {links.map(({id, icon:Icon, label}) => (
          <a key={id} href={'#'+id} aria-current={active===id?'location':undefined}
            className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[10px] font-semibold text-slate-600 hover:bg-muted aria-[current=location]:bg-emerald-500/10 aria-[current=location]:text-emerald-800 dark:text-slate-300 dark:aria-[current=location]:text-emerald-300 sm:text-xs md:flex-row md:px-2 md:text-sm lg:gap-2 lg:px-3">
            <Icon className="size-5 md:hidden lg:block lg:size-4" aria-hidden />
            {label}
          </a>
        ))}
      </nav>
    </TopHeader>
  )
}
