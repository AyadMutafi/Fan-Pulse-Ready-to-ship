'use client'

import NumberFlow, { usePrefersReducedMotion } from '@number-flow/react'
import { animate } from 'motion/mini'
import { useEffect, useLayoutEffect, useRef } from 'react'

const timing = { duration: 260, easing: 'ease-out' }
const format = { useGrouping: false } as const

// The text node provides the current value for assistive technology even
// while the decorative digit wheel is between two values.
export function LiveCount({value}: {value: number | null | undefined}) {
  const reduced = usePrefersReducedMotion()
  if (value == null || !Number.isSafeInteger(value) || value < 0) return <span className="live-count">—</span>
  return (
    <span className="live-count" data-live-count={value}>
      <span className="sr-only">{value}</span>
      {reduced ? <span aria-hidden>{value}</span> :
        <NumberFlow aria-hidden value={value} locales="en" format={format}
          respectMotionPreference transformTiming={timing} spinTiming={timing} opacityTiming={timing}/>}
    </span>
  )
}

// Clip fixed-size segments so changes never move another element.
// An empty or unavailable tally has no coloured segment.
function Segment({left,right,color}:{left:number;right:number;color:string}) {
  const reduced=usePrefersReducedMotion()
  const ref=useRef<HTMLSpanElement>(null)
  const clip='inset(0 '+right+'% 0 '+left+'%)'
  const previous=useRef(clip)
  useLayoutEffect(()=>{
    const el=ref.current
    const from=previous.current
    previous.current=clip
    if(!el || reduced || from===clip || !el.animate)return
    const animation=animate(el,{clipPath:[from,clip]},{duration:0.26,ease:'easeOut'})
    return ()=>{ animation.cancel() }
  },[clip,reduced])
  return <span ref={ref} className={'absolute inset-0 '+color} style={{clipPath:clip}}/>
}

export function ReactionBar({counts,colors,className}:{
  counts?:readonly number[];colors:readonly string[];className:string
}) {
  const total=counts?.reduce((a,b)=>a+b,0)??0
  return <div aria-hidden className={'relative '+className} data-reaction-bar="">
    {counts?.map((n,i)=>{
      const before=counts.slice(0,i).reduce((a,b)=>a+b,0)
      return <Segment key={i} color={colors[i]} left={total?100*before/total:0}
        right={total?100*(total-before-n)/total:100}/>
    })}
  </div>
}

// Reveal once upon entry. Content stays visible with no JS, reduced motion
// or missing observer support. No translation or layout changes.
export function useSectionReveal() {
  const ref=useRef<HTMLElement>(null)
  const reduced=usePrefersReducedMotion()
  const seen=useRef(false)
  useEffect(()=>{
    const element=ref.current
    if(!element || seen.current || !element.animate || typeof IntersectionObserver==='undefined')return
    if(reduced){seen.current=true;return}
    let stop:(()=>void)|undefined
    const observer=new IntersectionObserver(entries=>{
      if(!entries.some(e=>e.isIntersecting)||seen.current)return
      observer.disconnect()
      seen.current=true
      if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
      const animation=animate(element,{opacity:[0.86,1]},{duration:0.18,ease:'easeOut'})
      stop=()=>animation.cancel()
    })
    observer.observe(element)
    return ()=>{observer.disconnect();stop?.()}
  },[reduced])
  return ref
}
