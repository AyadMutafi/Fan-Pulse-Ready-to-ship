'use client'

import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronDown, Globe2, Plus, Share2, Trophy, X } from 'lucide-react'
import type { GlobalPulse } from '@/lib/global-pulse'
import { awards, cleanPicks, playerKey, readPicks, type Picks } from '@/lib/award-picks'
import { VERIFIED_BALLON_DOR_CONTENDERS } from '@/lib/ballon-dor'
import ClubLogo from './common/ClubLogo'

const storageKey = 'fanpulse:personal-awards:2026-27:v1'
const action = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl hover:bg-muted disabled:opacity-30'
const green = 'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-400 dark:text-emerald-950 dark:hover:bg-emerald-300'

function Race({ pulse }: { pulse: GlobalPulse }) {
  const [open,setOpen] = useState('')
  const last=pulse.counted.at(-1)
  if(!last||pulse.leaders.length<5)return <p className="p-5 text-sm">The race opens when five players have verified fan reactions in one round. You can still build your own five.</p>
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs font-bold">
      <span>{pulse.scope} pilot · MW {last}</span>
      <span className="rounded-full bg-muted px-2.5 py-1">{pulse.provisional.length?'Provisional':'Published'} · {pulse.counted.length} {pulse.counted.length===1?'round':'rounds'}</span>
    </div>
    <p className="pb-2 text-xs text-muted-foreground">Only EPL results count so far. Tap a player for weekly sources.</p>
    <ol className="divide-y">
      {pulse.leaders.map(p=>{
        const expanded=open===p.id
        const mood=p.mood
        return <li key={p.id}>
          <button type="button" aria-expanded={expanded} onClick={()=>setOpen(expanded?'':p.id)}
            className="flex w-full items-center gap-2 rounded-lg py-3 text-left hover:bg-muted/60 sm:gap-3">
            <span className="w-5 text-center text-lg font-black italic tabular-nums text-emerald-700 dark:text-emerald-300">{p.rank}</span>
            <ClubLogo code={p.club} size={28}/>
            <span className="min-w-0 flex-1">
              <span className="block break-words text-sm font-extrabold">{p.name}</span>
              <span className="block text-xs text-muted-foreground">{p.club} · {p.reactions} {p.reactions===1?'reaction':'reactions'}</span>
            </span>
            {p.movement!==null&&<span className="text-xs font-bold" aria-label={`Change in rank: ${p.movement}`}>{p.movement>0?'↑ '+p.movement:p.movement<0?'↓ '+Math.abs(p.movement):'–'}</span>}
            {mood&&p.finishes[0]?.url&&<span role="img" aria-label={mood.label} className="text-3xl">{mood.emoji}</span>}
            <ChevronDown size={16} aria-hidden className={expanded?'rotate-180':''}/>
          </button>
          {expanded&&<div className="mb-2 rounded-xl bg-muted/60 px-3 py-2 text-xs">
            <p className="font-semibold">{p.name} · {mood?.label}</p>
            {p.finishes.map(f=><a key={f.week} className="flex min-h-11 items-center justify-between gap-1 font-semibold underline" href={f.url} rel="noopener noreferrer" target="_blank">
              MW {f.week} · #{f.rank} <span>Fan source <ArrowUpRight className="inline" size={14} aria-hidden/></span>
            </a>)}
          </div>}
        </li>
      })}
    </ol>
    <details className="border-t text-xs text-muted-foreground">
      <summary className="cursor-pointer py-4 font-bold">How the race works</summary>
      <p className="pb-3 leading-relaxed">Weekly Top 5 finishes add up across MW {pulse.counted.join(', ')}. Fan sentiment carries 50%, match rating 30% and evidence 20%. Missing ratings redistribute their weight. Emoji show average fan mood. Arrows compare the previous published round.</p>
    </details>
  </>
}

function MyFive({ candidates }: {candidates:string[]}) {
  const [lists,setLists]=useState<Picks>([[],[]])
  const [award,choose]=useState<0|1>(0)
  const [name,setName]=useState('')
  const [notice,setNotice]=useState('')
  const [local,setLocal]=useState(true)
  const [ready,setReady]=useState(false)
  const list=lists[award]
  useEffect(()=>{
    try{setLists(readPicks(localStorage.getItem(storageKey)))}catch{setLocal(false)}
    setReady(true)
  },[])
  const update=(value:string[])=>{
    const clean=cleanPicks(value)
    if(clean.length!==value.length){setNotice('Choose a different player or check the spelling.');return}
    const next:Picks=[lists[0],lists[1]]
    next[award]=clean
    setLists(next)
    setName('')
    setNotice('')
    try{localStorage.setItem(storageKey,JSON.stringify(next));setLocal(true)}catch{setLocal(false)}
  }
  const move=(index:number,step:number)=>{
    const next=list.slice()
    next.splice(index+step,0,...next.splice(index,1))
    update(next)
  }
  // Archive supplies names only. Neither historic scores nor user selections enter the race.
  const options=[...new Set([...candidates,...VERIFIED_BALLON_DOR_CONTENDERS.map(c=>c.name)])]
    .sort().filter(s=>playerKey(s).includes(playerKey(name))&&!list.some(n=>playerKey(n)===playerKey(s))).slice(0,6)
  const share=async()=>{
    const text=[`My ${awards[award]} Top 5 · FanPulse`,...list.map((s,i)=>`${i+1}. ${s}`),location.origin+'/#global-pulse'].join('\n')
    try{
      if(navigator.share)await navigator.share({text})
      else{await navigator.clipboard.writeText(text);setNotice('Copied your five.')}
    }catch(e){if((e as Error).name!=='AbortError')setNotice('Sharing unavailable. Select and copy your list instead.')}
  }
  return <div className="py-4">
    <div role="group" aria-label="Choose award" className="flex gap-2">
      {awards.map((label,i)=><button key={label} className="min-h-11 flex-1 rounded-xl border text-sm font-bold aria-pressed:border-emerald-600 aria-pressed:bg-emerald-600/10" aria-pressed={award===i}
        onClick={()=>{choose(i===0?0:1);setNotice('');setName('')}}>{label}</button>)}
    </div>
    <p className="my-3 text-xs text-muted-foreground">{local?'Saved on this device.':'Storage unavailable. Keep this tab open.'} Your picks don’t affect public rankings.</p>
    <ol className="divide-y">{list.map((s,i)=><li key={s} className="flex items-center gap-1 text-sm">
      <b className="w-5 text-emerald-700 dark:text-emerald-300">{i+1}</b>
      <span className="min-w-0 flex-1 break-words font-bold">{s}</span>
      <button className={action} aria-label={'Move '+s+' up'} disabled={!i} onClick={()=>move(i,-1)}><ArrowUp size={16}/></button>
      <button className={action} aria-label={'Move '+s+' down'} disabled={i===list.length-1} onClick={()=>move(i,1)}><ArrowDown size={16}/></button>
      <button className={action} aria-label={'Remove '+s} onClick={()=>update(list.filter(n=>n!==s))}><X size={16}/></button>
    </li>)}</ol>
    {list.length<5?<form className="mt-3" onSubmit={e=>{e.preventDefault();update([...list,name])}}>
      <label htmlFor="pick-name" className="text-sm font-bold">Pick #{list.length+1} · Any league</label>
      <div className="mt-2 flex gap-2">
        <input id="pick-name" className="min-w-0 flex-1 rounded-xl border bg-background px-3 text-base" placeholder="Type a player’s name" value={name} maxLength={50} onChange={e=>setName(e.target.value)}/>
        <button disabled={!ready||!name.trim()} aria-label="Add player" className={action+' '+green}><Plus size={18}/></button>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-2">{options.map(s=><button disabled={!ready} className="min-h-11 max-w-full truncate text-xs font-semibold text-emerald-800 underline dark:text-emerald-300" type="button" key={s} onClick={()=>update([...list,s])}>{s}</button>)}</div>
    </form>:<button onClick={share} className={action+' '+green+' mt-4 w-full gap-2 text-sm font-bold'}><Share2 size={16}/>Share my five</button>}
    <p role="status" className="pt-2 text-xs">{notice}</p>
  </div>
}

export function GlobalPlayerPulse({pulse,loading,failed,retry}:{
  pulse?:GlobalPulse;loading:boolean;failed:boolean;retry:()=>void
}) {
  const [mine,setMine]=useState(false)
  return <section id="global-pulse" aria-labelledby="pulse-title" className="mt-5 grid scroll-mt-24 overflow-hidden rounded-3xl border bg-card md:grid-cols-[2fr_3fr]">
    <div className="relative isolate flex flex-col justify-between overflow-hidden bg-[#052e28] p-5 text-white sm:p-7">
      <div className="pointer-events-none absolute -right-16 -top-16 -z-10 rotate-12 text-emerald-300/20 md:top-8">
        <Globe2 size={278} strokeWidth={0.45}/>
      </div>
      <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[.17em] text-emerald-200"><Trophy size={15}/>Awards watch · 2026/27</div>
      <h2 id="pulse-title" className="my-4 max-w-64 text-3xl font-black leading-[.98] tracking-tight sm:text-4xl">Global Player <span className="text-emerald-300">Pulse</span></h2>
      <div>
        <p className="max-w-72 text-sm leading-snug text-emerald-50">Who deserves the Ballon d’Or or The Best FIFA award? Pick five players from anywhere in the world.</p>
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-black/30 p-1 text-sm font-bold" role="group" aria-label="Global Player Pulse view">
          {['Fan race','My Top 5'].map((label,i)=><button key={label} onClick={()=>setMine(i===1)} aria-pressed={mine===(i===1)} className="flex min-h-11 items-center justify-center gap-1 rounded-xl aria-pressed:bg-emerald-300 aria-pressed:text-emerald-950">
            {mine===(i===1)&&<Check size={15} aria-hidden/>}{label}</button>)}
        </div>
        <p className="mt-3 text-xs text-emerald-100">Independent fan race · No official votes</p>
      </div>
    </div>
    <div className="min-w-0 px-4 sm:px-6" hidden={mine}>
      {loading?<p role="status" className="py-6">Loading the fan race…</p>:failed||!pulse?
        <div className="py-6 text-sm">Fan race unavailable. <button className="min-h-11 underline" onClick={retry}>Try again</button></div>:
        <Race pulse={pulse}/>}
    </div>
    <div className="min-w-0 px-4 sm:px-6" hidden={!mine}><MyFive candidates={pulse?.candidates??[]}/></div>
  </section>
}
