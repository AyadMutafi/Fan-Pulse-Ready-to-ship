'use client'
import {track} from '@/lib/visitor-events'
import { LiveCount, ReactionBar } from './LiveNumbers'
import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { verdicts } from '@/lib/participation'
import { validReceipt, isSplit, type Receipt } from '@/lib/poll-receipt'

type Totals = Record<string,number[]>
const queryKey=['context-poll-totals']
const memory = new Map<string,Receipt>()
const locks = new Set<string>()
function restore(key:string) {
  let value:unknown=memory.get(key)
  try { value=JSON.parse(localStorage.getItem(key)??'null')??value } catch {}
  return validReceipt(value,Date.now())?value:undefined
}
async function totals({signal}:{signal:AbortSignal}):Promise<Totals> {
  const res=await fetch('/api/reactions',{signal,cache:'no-store'})
  if(!res.ok)throw Error('Unavailable')
  const data=await res.json()
  if(!data?.totals || typeof data.totals!=='object' || Array.isArray(data.totals) ||
    !Object.values(data.totals).every(isSplit))throw Error('Invalid totals')
  return data.totals
}
export function QuickPoll({kind,target}:{kind:'report'|'match';target:string|number}) {
  const report=kind==='report'
  const topic='2026-27:'+kind+':'+target
  const key='fp:'+kind+':2026-27:'+target
  const client=useQueryClient()
  const tally=useQuery({queryKey,queryFn:totals,staleTime:30000,retry:false,refetchInterval:60000})
  const [saved,setSaved]=useState<Receipt>()
  const [pending,setPending]=useState(false)
  const [error,setError]=useState('')
  const active=useRef(key)
  useEffect(()=>{
    active.current=key
    const read=()=>setSaved(restore(key))
    read()
    window.addEventListener('storage',read)
    return ()=>window.removeEventListener('storage',read)
  },[key])
  const counts=tally.data ? tally.data[topic]??[0,0,0] : saved?.counts
  const total=counts?.reduce((a,b)=>a+b,0)
  const labels=report?['Backing','Mixed','Cooling']:['Fair','Unsure','Robbed']
  const icons=report?['🔥','😐','🧊']:['🤝','🤔','🤬']
  const colors=report?['bg-orange-500','bg-amber-400','bg-sky-500']:['bg-emerald-500','bg-amber-400','bg-rose-500']
  async function send(vote:string){
    const existing=restore(key)??saved
    if(locks.has(key)||pending||existing&&(!report||existing.vote===vote))return
    locks.add(key)
    setPending(true)
    setError('')
    try{
      const res=await fetch('/api/reactions',{method:'POST',
        headers:{'Content-Type':'application/json','X-FanPulse-Ballot':'1'},
        body:JSON.stringify({kind,target,vote}),signal:AbortSignal.timeout(12000)})
      if(!res.ok)throw Error(res.status===422?'Poll closed.':'Could not save. Try again.')
      const data=await res.json()
      const receipt={vote:data.vote,total:data.total,counts:data.counts,time:Date.now()}
      if(!validReceipt(receipt,Date.now()) || !isSplit(receipt.counts) || report&&receipt.vote!==vote)
        throw Error('Invalid receipt')
      if(receipt.vote===vote)track('vote_cast',report?'heat':'fair')
      memory.set(key,receipt)
      try {localStorage.setItem(key,JSON.stringify(receipt))}catch{}
      if(active.current===key)setSaved(receipt)
      await client.cancelQueries({queryKey})
      client.setQueryData<Totals>(queryKey,prev=>prev?{...prev,[topic]:receipt.counts}:prev)
      void client.invalidateQueries({queryKey})
    }catch(e){
      setError(e instanceof Error && e.message==='Poll closed.'?e.message:'Could not confirm vote. Try again.')
    }finally{
      locks.delete(key)
      setPending(false)
    }
  }
  return (
    <fieldset disabled={pending||(!report&&!!saved)} className="mt-3 min-w-0 text-xs">
      <legend className="font-bold">{report?'Would you back this move?':'Was the result fair?'}</legend>
      <ReactionBar colors={colors} counts={counts} className="my-2 h-2 overflow-hidden rounded-full bg-muted"/>
      <div className="grid grid-cols-3 gap-1">
        {verdicts.map((v,i)=><button key={v} type="button" aria-pressed={saved?.vote===v}
          aria-label={labels[i]+' · '+(counts?counts[i]+' votes':'tally unavailable')}
          onClick={()=>send(v)}
          className="min-h-14 min-w-0 rounded-xl border py-1 font-semibold hover:border-emerald-500 aria-pressed:border-emerald-600 aria-pressed:bg-emerald-500/15">
          <span aria-hidden className="block text-xl">{icons[i]}</span>
          {labels[i]} <LiveCount value={counts?.[i]}/>
        </button>)}
      </div>
      <p role="status" className="mt-1 min-h-4 text-muted-foreground">
        {error || <>{pending?'Saving… · ':saved?'Saved · ':''}{total!==undefined && <><LiveCount value={total}/> {total===1?'vote':'votes'}</>}</>}
        {tally.isError && !error && ' · Live totals unavailable'}
      </p>
    </fieldset>
  )
}
