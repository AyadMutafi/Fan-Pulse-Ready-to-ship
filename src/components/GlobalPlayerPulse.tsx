'use client'

import { EvidencePanel } from './EvidencePanel'
import { LiveCount, useSectionReveal } from './LiveNumbers'
import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpRight, Check, ChevronDown, Globe2, Plus, Share2, Trophy, X } from 'lucide-react'
import type { GlobalPulse } from '@/lib/global-pulse'
import { cleanPicks, playerKey, readPicks, type Picks } from '@/lib/award-picks'
import ClubLogo from './common/ClubLogo'

const storageKey = 'fanpulse:personal-awards:2026-27:v1'
const action = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl hover:bg-muted disabled:opacity-30'
const green = 'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-400 dark:text-emerald-950 dark:hover:bg-emerald-300'

function Worldwide({ pulse }: { pulse: GlobalPulse }) {
  const [selected,setSelected]=useState(0)
  const league=pulse.competitions[selected]??pulse.competitions[0]
  return <div className="py-5">
    <div className="flex items-center justify-between gap-3 text-xs font-bold">
      <span>Global Top 5</span>
      <span className="text-muted-foreground">7 days before {pulse.asOf} UTC</span>
    </div>
    {pulse.leaders.length?<ol className="divide-y">{pulse.leaders.map((p,i)=>
      <li key={p.id}><details>
        <summary className="flex cursor-pointer items-center gap-3 py-3">
          <b className="text-lg text-emerald-700 dark:text-emerald-300">{i+1}</b>
          <span className="flex-1 text-sm font-bold">{p.name}<small className="block font-normal">{p.club} · <LiveCount value={p.reactions}/> reactions</small></span>
          {p.mood&&p.urls[0]&&<span role="img" aria-label={p.mood.label} className="text-3xl">{p.mood.emoji}</span>}
          <ChevronDown size={16}/>
        </summary>
        {p.urls.map((url,j)=><a key={url} href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 px-2 text-xs underline">Fan source {j+1}<ArrowUpRight size={14}/></a>)}
      </details></li>)}</ol>:
      <><p className="my-3 rounded-xl bg-muted p-3 text-sm">Waiting for verified fan reactions. <LiveCount value={pulse.covered}/> of <LiveCount value={pulse.candidates.length}/> players have evidence. The ranking opens at five.</p><EvidencePanel stats={pulse.evidence} /></>}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
      <label htmlFor="competition" className="text-sm font-bold">Rating shortlist</label>
      <select className="min-h-11 rounded-xl border bg-background px-2 text-sm" id="competition" value={selected} onChange={e=>setSelected(Number(e.target.value))}>
        {pulse.competitions.map((c,i)=><option key={c.name} value={i}>{c.name}</option>)}
      </select>
    </div>
    <p className="my-2 text-xs text-muted-foreground">Five by season rating, shown alphabetically. Only fan reactions decide the global order.</p>
    <ul className="divide-y">{[...league.players].sort((a,b)=>a.name.localeCompare(b.name,'en')).map(p=>
      <li key={p.id} className="flex justify-between gap-3 py-2 text-sm"><b>{p.name}</b><span className="text-muted-foreground">{p.club}</span></li>)}</ul>
    <a href={league.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-xs underline">StatMuse · {pulse.asOf}<ArrowUpRight size={14}/></a>
    <details className="text-xs text-muted-foreground">
      <summary className="cursor-pointer py-3 font-bold">How fans decide</summary>
      From {pulse.from} through the last complete UTC day before {pulse.asOf}, we count one reviewed reaction per author per player. Small samples move toward neutral. Ties favour more reactions. Players in two competitions count once.
    </details>
  </div>
}

function MyFive({ candidates }: {candidates:string[]}) {
  const [lists,setLists]=useState<Picks>([[],[]])
  const [name,setName]=useState('')
  const [notice,setNotice]=useState('')
  const [local,setLocal]=useState(true)
  const [ready,setReady]=useState(false)
  const list=lists[0]
  useEffect(()=>{
    try{setLists(readPicks(localStorage.getItem(storageKey)))}catch{setLocal(false)}
    setReady(true)
  },[])
  const update=(value:string[])=>{
    const clean=cleanPicks(value)
    if(clean.length!==value.length){setNotice('Choose a different player or check the spelling.');return}
    const next:Picks=[lists[0],lists[1]]
    next[0]=clean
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
  const options=[...candidates]
    .sort().filter(s=>playerKey(s).includes(playerKey(name))&&!list.some(n=>playerKey(n)===playerKey(s))).slice(0,6)
  const share=async()=>{
    const text=[`My global Top 5 · FanPulse`,...list.map((s,i)=>`${i+1}. ${s}`),location.origin+'/#global-pulse'].join('\n')
    try{
      if(navigator.share)await navigator.share({text})
      else{await navigator.clipboard.writeText(text);setNotice('Copied your five.')}
    }catch(e){if((e as Error).name!=='AbortError')setNotice('Sharing unavailable. Select and copy your list instead.')}
  }
  return <div className="py-4">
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
  const reveal=useSectionReveal()
  return <section ref={reveal} id="global-pulse" aria-labelledby="pulse-title" className="mt-5 grid scroll-mt-24 overflow-hidden rounded-3xl border bg-card md:grid-cols-[2fr_3fr]">
    <div className="relative isolate flex flex-col justify-between overflow-hidden bg-[#052e28] p-5 text-white sm:p-7">
      <div className="pointer-events-none absolute -right-16 -top-16 -z-10 rotate-12 text-emerald-300/20 md:top-8">
        <Globe2 size={278} strokeWidth={0.45}/>
      </div>
      <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[.17em] text-emerald-200"><Trophy size={15}/>Six competitions · 2026/27</div>
      <h2 id="pulse-title" className="my-4 max-w-64 text-3xl font-black leading-[.98] tracking-tight sm:text-4xl">Global Player <span className="text-emerald-300">Pulse</span></h2>
      <div>
        <p className="max-w-72 text-sm leading-snug text-emerald-50">Who are fans backing right now? Explore the shortlist or build your own five.</p>
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-2xl bg-black/30 p-1 text-sm font-bold" role="group" aria-label="Global Player Pulse view">
          {['Fan Top 5','My Top 5'].map((label,i)=><button key={label} onClick={()=>setMine(i===1)} aria-pressed={mine===(i===1)} className="flex min-h-11 items-center justify-center gap-1 rounded-xl aria-pressed:bg-emerald-300 aria-pressed:text-emerald-950">
            {mine===(i===1)&&<Check size={15} aria-hidden/>}{label}</button>)}
        </div>
        <p className="mt-3 text-xs text-emerald-100">Five major European leagues + Champions League</p>
      </div>
    </div>
    <div className="min-w-0 px-4 sm:px-6" hidden={mine}>
      {loading?<p role="status" className="min-h-[40rem] py-6">Loading fan reactions…</p>:failed||!pulse?
        <div className="py-6 text-sm">Fan Top 5 unavailable. <button className="min-h-11 underline" onClick={retry}>Try again</button></div>:
        <Worldwide pulse={pulse}/>}
    </div>
    <div className="min-w-0 px-4 sm:px-6" hidden={!mine}><MyFive candidates={pulse?.candidates??[]}/></div>
  </section>
}
