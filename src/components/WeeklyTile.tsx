import { useState } from 'react'
import { leagueBadge, getTOTWCrestUrl } from '@/lib/totw-crests'
import { boardMood, type TOTWPlayerData } from '@/lib/totw-view'

export function WeeklyCrest({ code, size = 20 }: { code: string; size?: number }) {
  const url = getTOTWCrestUrl(code) ?? leagueBadge(code)
  const [failed, setFailed] = useState('')
  return (
    <span className="grid shrink-0 place-items-center rounded-full bg-white p-0.5 text-[9px] font-black text-slate-900 shadow-md">
      {url && failed !== url ? (
        <img src={url} width={size} height={size} alt={code} onError={() => setFailed(url)} />
      ) : (
        code
      )}
    </span>
  )
}

export function WeeklyTile({ player, flops }: { player: TOTWPlayerData; flops: boolean }) {
  const mood = boardMood(player)
  if (!mood || !player.evidenceUrl) return null
  return (
    <>
      <span
        className={`relative grid size-[clamp(2.85rem,13.5vw,3.75rem)] place-items-center rounded-full border-2 bg-white shadow-lg ring-2 ring-white/60 ${flops ? 'border-rose-500' : 'border-emerald-500'}`}
      >
        <span role="img" aria-label={mood.label} className="text-[clamp(1.9rem,9vw,2.6rem)] leading-none">
          {mood.emoji}
        </span>
        <span
          className={`absolute -left-2 -top-1.5 min-w-6 -rotate-12 rounded-lg border-[1.5px] border-white px-1 py-0.5 text-[11px] font-black leading-tight text-white shadow ${flops ? 'bg-rose-600' : 'bg-emerald-700'}`}
        >
          {mood.score}
        </span>
        <span className="absolute -bottom-1 -right-1.5">
          <WeeklyCrest code={player.teamCode} />
        </span>
      </span>
      <span className="mt-2 block max-w-full truncate rounded-full bg-white px-2 py-1 text-[10px] font-black uppercase leading-none tracking-tight text-slate-950 shadow-sm">
        {player.playerName.trim().match(/(?:\b(?:mac|de|van|von|da|del|dos|der)\s+)*\S+$/i)?.[0]}
      </span>
    </>
  )
}

export function FieldLines() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 size-full text-white/25"
      viewBox="0 0 360 500"
      preserveAspectRatio="none"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
    >
      <rect x="12" y="12" width="336" height="476" rx="15" />
      <path d="M12 250H348" />
      <circle cx="180" cy="250" r="44" />
      <circle cx="180" cy="250" r="2" fill="currentColor" />
      {[0, 180].map((angle) => (
        <g key={angle} transform={`rotate(${angle} 180 250)`}>
          <path d="M91 12V89H269V12M138 12V39H222V12M150 89Q180 119 210 89" />
          <circle cx="180" cy="66" r="2" fill="currentColor" />
        </g>
      ))}
    </svg>
  )
}
