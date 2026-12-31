// Only the two approved editorial publishers. Discover dated articles for
// review, never enable the old paid X discovery or promote automatically.
import {join} from 'node:path'
import {existsSync,readFileSync} from 'node:fs'
import {folder,save} from './backfill.mjs'
import {recentReports} from '../src/lib/transfer-pulse/reviewed-reports.ts'
const italian='https://www.gianlucadimarzio.com'
const sky='https://www.skysports.com'
async function page(url){
  const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(8500)})
  if(!r.ok)throw Error('Feed unavailable')
  return r.text()
}
export async function daily(dir,load=page,now=Date.now()){
  const path=join(folder(dir),'transfer-review.json')
  const day=new Date(now).toISOString().slice(0,10)
  const prior=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):{}
  if(prior.day===day&&prior.complete)return
  const indexed=new Map()
  function add(url,date,tier){
    const time=Date.parse(date)
    if(time<=now&&now-time<21*86400000&&url.startsWith((tier===1?italian:sky)+'/'))
      indexed.set(url,{url,tier,date:new Date(time).toISOString().slice(0,10)})
  }
  for(const row of prior.links??[])add(row.url,row.date,row.tier)
  for(const row of recentReports('active',now))add(row.url,row.date,row.tier)
  const report={day,complete:false,links:[],failed:[]}
  function persist(){
    report.links=[...indexed.values()]
    save(path,report)
  }
  try{
    const xml=await load(sky+'/rss/12040')
    const items=xml.match(/<item>[\s\S]*?<\/item>/gi)
    if(!items?.length)throw Error()
    for(const item of items){
      if(!/transfer|loan|signing|bid for|talks with/i.test(item))continue
      const url=item.match(/<link>([^<]+)<\/link>/i)?.[1]
      if(url?.startsWith(sky+'/football/'))add(url,item.match(/<pubDate>([^<]+)/i)?.[1],2)
    }
  }catch{report.failed.push('Sky')}
  persist()
  try{
    const html=await load(italian+'/calciomercato/')
    const links=[...new Set([...html.matchAll(/href="(\/calciomercato\/[a-z0-9-]+-\d+)"/gi)].map(m=>italian+m[1]))]
    if(!links.length)throw Error()
    for(const url of links.slice(0,12)){
      if(indexed.has(url))continue
      try{
        const date=(await load(url)).match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1]
        if(!date)throw Error()
        add(url,date,1)
        persist()
      }catch{report.failed.push(url)}
    }
  }catch{report.failed.push('Di Marzio')}
  report.complete=!report.failed.length
  persist()
  return report
}
if(import.meta.main)await daily(process.env.FP_PRIVATE_DIR)
