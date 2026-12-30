// Refresh as a single dated release. Never overwrite a good snapshot on a partial read.
import {writeFileSync,renameSync} from 'node:fs'
const leagues={pl:'Premier League',laliga:'La Liga',seriea:'Serie A',bundesliga:'Bundesliga',ligue1:'Ligue 1',ucl:'Champions League'}
const clean=s=>s.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()
export function parseLeaders(html){
  const rows=[...html.matchAll(/<tr[ >][\s\S]*?<\/tr>/g)].map(m=>m[0])
  if(!/NAME Rating SEASON CLUB/.test(clean(rows[0]??'')))throw Error('Unknown table')
  let last=10
  const players=rows.slice(1,6).map((row,i)=>{
    const cells=[...row.matchAll(/<td[ >][\s\S]*?<\/td>/g)].map(m=>clean(m[0]))
    const m=row.match(/href="\/fc\/player\/[^"]+-(\d+)" title="([^"]+)"/)
    if(!m||+cells[0]!==i+1||cells[4]!=='2026-27'||!(+cells[3]>0&&+cells[3]<=last)||!cells[5])throw Error('Invalid rating row')
    last=+cells[3]
    return {id:m[1],name:m[2],club:cells[5]}
  })
  if(new Set(players.map(p=>p.id)).size!==5)throw Error('Incomplete shortlist')
  return players
}
export async function refresh(load){
  const competitions=[]
  for(const [key,name] of Object.entries(leagues)){
    const url='https://www.statmuse.com/fc/ask/best-average-rated-players?l='+key
    competitions.push({name,url,players:parseLeaders(await load(url,key))})
  }
  const result={asOf:new Date().toISOString().slice(0,10),competitions}
  const file=new URL('../src/lib/competition-leaders.json',import.meta.url)
  const tmp=new URL(file.href+'.tmp')
  writeFileSync(tmp,JSON.stringify(result,null,2)+'\n')
  renameSync(tmp,file)
}
if(import.meta.main)await refresh(async url=>{
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)})
  if(!response.ok)throw Error('Rating source unavailable')
  return response.text()
})
