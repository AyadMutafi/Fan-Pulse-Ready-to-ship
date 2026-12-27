// Run in a fresh, private directory outside the checkout. No login or third-party API.
import fs from 'node:fs'
import {setTimeout as pause} from 'node:timers/promises'
import pages from '../tests/fixtures/football-800.json' with {type:'json'}
const hosts={ar:'vb.alhilal.com',en:'arsenal-mania.com',fr:'forum.gunners.fr',it:'www.vecchiasignora.com',es:'foros.acb.com',pt:'www.forumscp.com',ca:'barcissim.blogspot.com',ro:'forum.fanclub.ro'}
export function allowed(lang,u){
  return u.protocol==='https:'&&u.host===hosts[lang]&&!u.username&&!u.password
}
export function discover({lang,url},html){
  const base=new URL(url), result=new Set()
  for(const [,href] of html.matchAll(/<a\s[^>]*?href=["']([^"'<>]+)["']/gi)){
    let u
    try{u=new URL(href.replaceAll('&amp;','&'),base)}catch{continue}
    if(!allowed(lang,u)||u.hash)continue
    const path=u.pathname
    const ok={
      en:path.startsWith(base.pathname.replace(/page-\d+$/,''))&&/\/page-\d+$/.test(path)&&!u.search,
      fr:path.startsWith(base.pathname.replace(/page\/\d+\/$/,''))&&/\/page\/\d+\/$/.test(path)&&!u.search,
      ca:/^\/\d{4}\/\d\d\/[\w-]+\.html$/.test(path)&&(!u.search||u.search==='?m=0'),
      ar:/^\/t\d+(?:-\d+)?\.html$/.test(path)&&(!u.search||u.search==='?m=0'),
      ro:path===base.pathname&&u.searchParams.get('t')===base.searchParams.get('t')&&/^\?(?:(?:f|t|start)=\d+&?)+$/.test(u.search),
      es:path===base.pathname&&u.search.split('&')[0]===base.search.split('&')[0]&&/^\?thread\/[^&]+&pageNo=\d+$/.test(u.search),
      pt:path===base.pathname&&/^\?page=\d+$/.test(u.search),
      it:path===base.pathname&&/^\?page=\d+$/.test(u.search)
    }[lang]
    if(ok&&u.href!==url)result.add(u.href)
  }
  return [...result]
}
export async function collect(dir,expand=false,limit=Infinity){
  fs.mkdirSync(dir,{mode:0o700})
  const pinned=process.argv.includes("--training")
  const extra=pinned?JSON.parse(fs.readFileSync("tests/fixtures/football-expansion.json")):[]
  const sources=[...new Map([...pages,...extra].map(p=>[p.url,p])).values()].map(({lang,url})=>({lang,url}))
  const seen=new Set(sources.map(s=>s.url))
  let failures=0
  await Promise.all(Object.keys(hosts).map(async lang=>{
    let added=0,count=0
    for(const [i,page] of sources.entries()){
      if(page.lang!==lang)continue
      if(count++>=limit)break
      try{
        if(!allowed(lang,new URL(page.url)))throw Error('Host rejected')
        if(count>1)await pause(2000)
        const r=await fetch(page.url,{redirect:'error',signal:AbortSignal.timeout(20000)})
        if(!r.ok||!r.headers.get('content-type')?.includes('text/html'))throw Error('HTTP '+r.status)
        const decoder=new TextDecoder(r.headers.get('content-type').match(/charset=([\w-]+)/i)?.[1]||'utf8')
        let html=''
        for await(const chunk of r.body){
          html+=decoder.decode(chunk,{stream:true})
          if(html.length>5000000)throw Error('Page too large')
        }
        html+=decoder.decode()
        fs.writeFileSync(dir+'/'+i+'.html',html,{mode:0o600})
        if(expand&&i<pages.length)for(const url of discover(page,html)){
          if(added>=3||seen.has(url))continue
          seen.add(url)
          sources.push({lang,url})
          added++
        }
      }catch(e){console.error(lang,i,e.message);failures++;break}
    }
  }))
  fs.writeFileSync(dir+'/sources.json',JSON.stringify(sources),{mode:0o600})
  if(failures)throw Error('Incomplete fetch. Failed hosts stopped.')
}
if(import.meta.main)await collect(process.argv[2],process.argv.includes('--discover'))
