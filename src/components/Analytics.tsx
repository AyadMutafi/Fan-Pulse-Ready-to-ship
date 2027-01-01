'use client'

import {useEffect} from 'react'
import {configured,siteId,track} from '@/lib/visitor-events'

export function Analytics() {
  useEffect(()=>{
    if (!configured(siteId) || location.pathname!=='/') return
    const nav=document.querySelector('nav[aria-label="Main navigation"]')
    if (!nav) return
    const landing=location.hash.slice(1)
    let previous=''
    let timer:number
    // Follow the highlighted navigation item, including scroll and keyboard
    // navigation. Ignore sections passed through during a smooth scroll.
    function view(){
      clearTimeout(timer)
      timer=window.setTimeout(()=>{
        const section=nav?.querySelector<HTMLAnchorElement>('a[aria-current="location"]')?.hash.slice(1)
        if(section && section!==previous){
          previous=section
          track('section_view',section)
        }
      },300)
    }
    const observer=new MutationObserver(view)
    observer.observe(nav,{subtree:true,attributes:true,attributeFilter:['aria-current']})
    const frame=requestAnimationFrame(()=>{
      if(landing)track('deep_link_landing',landing==='global-pulse'?'sentiments':landing)
      view()
    })
    function source(e:MouseEvent){
      const link=e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[target="_blank"]') : null
      if(!link || link.protocol!=='https:' || link.origin===location.origin || link.relList.contains('sponsored'))return
      const section=link.closest('main > section[id]')?.id ?? (link.closest('[role="dialog"]') && previous)
      if(section)track('source_link_click',section)
    }
    document.addEventListener('click',source,true)
    return ()=>{
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('click',source,true)
    }
  },[])
  return null
}
