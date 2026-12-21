import { useState } from 'react'
import { MessageCirclePlus } from 'lucide-react'
import { getTOTWCrestUrl } from '@/lib/totw-crests'
import type { TOTWPlayerData } from '@/lib/totw-view'

export function WeeklyTile({ player, reaction, flops, personal = false, highlighted = false }: {
  player: TOTWPlayerData
  reaction?: { label: string; emoji: string } | null
  flops: boolean
  personal?: boolean
  highlighted?: boolean
}) {
  const [failed, setFailed] = useState('')
  const url = getTOTWCrestUrl(player.teamCode)
  return (
    <span className={`relative inline-grid size-[clamp(2.9rem,13vw,4rem)] place-items-center rounded-[29%] border-2 bg-white text-[#102e26] shadow-lg motion-safe:transition-transform motion-safe:group-hover:scale-105 motion-safe:group-active:scale-95 ${flops ? 'border-red-400' : 'border-emerald-400'} ${highlighted ? 'ring-4 ring-white' : ''}`}>
      {reaction ? (
        <span role="img" aria-label={personal ? 'Your vote · ' + reaction.label : reaction.label} className="text-[clamp(2rem,9vw,2.8rem)] leading-none">{reaction.emoji}</span>
      ) : (
        <><MessageCirclePlus className="size-6" aria-hidden="true" /><span className="sr-only">Unrated</span></>
      )}
      <span aria-hidden="true" className={`absolute -left-2 -top-1.5 -rotate-12 rounded-md border-2 border-white px-1 py-0.5 text-[9px] font-black leading-none text-white shadow-sm sm:text-[10px] ${flops ? 'bg-red-700' : 'bg-emerald-800'}`}>{personal ? 'YOU' : player.position}</span>
      <span aria-hidden="true" className="absolute -bottom-1.5 -right-1.5 grid min-h-6 min-w-6 place-items-center rounded-lg bg-white p-0.5 text-[9px] font-black shadow-md">
        {url && url !== failed ? <img width={19} height={19} src={url} alt="" onError={() => setFailed(url)} /> : player.teamCode}
      </span>
    </span>
  )
}

export function FieldLines() {
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full text-white/25" viewBox="0 0 360 500" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="1.3">
      <rect x="12" y="12" width="336" height="476" rx="15" />
      <path d="M12 250H348" />
      <circle cx="180" cy="250" r="44" />
      <circle cx="180" cy="250" r="2" fill="currentColor" />
      {[0,180].map(angle => <g key={angle} transform={`rotate(${angle} 180 250)`}>
        <path d="M91 12V89H269V12M138 12V39H222V12M150 89Q180 119 210 89" />
        <circle cx="180" cy="66" r="2" fill="currentColor" />
      </g>)}
    </svg>
  )
}
