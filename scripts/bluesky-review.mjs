// Offline sensitivity analysis only. Counts cannot authorize evidence.
import {createHash} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {origin} from './public-reactions.mjs'
import {postIdentity} from '../src/lib/fan-xi.ts'

export function summarize(week,state,queue,summary,extra={}) {
  const cutoff=state.timing?.cutoff
  if (![17,18].includes(week)||state.week!==week||state.season!==2026||
      !state.reviewOnly||!summary.reviewOnly||summary.week!==week||
      !Number.isSafeInteger(cutoff)||summary.cutoff!==cutoff||
      !(Date.parse(queue.asOf)>cutoff)||queue.asOf!==summary.asOf||
      !summary.counts?.Bluesky||summary.counts.Bluesky.pending||summary.counts.Bluesky.readFailed)
    throw Error('Incomplete or mixed origin receipts')
  const items=state.items.filter(i=>['Mastodon','Bluesky'].includes(i.platform))
  // Bind to the exact v4 review inputs. A different format requires re-review.
  const fingerprint=createHash('sha256').update(JSON.stringify([4,week,items,state.signature,cutoff,extra])).digest('hex')
  if (queue.fingerprint!==fingerprint) throw Error('Checkpoint changed')
  const sky=items.filter(i=>i.platform==='Bluesky')
  const index=new Map(sky.map(i=>[i.url,i]))
  const counts=summary.counts.Bluesky
  if(index.size!==sky.length||Object.values(counts).reduce((a,b)=>a+b,0)!==sky.length)
    throw Error('Inventory mismatch')
  const authors=new Set(),urls=new Set(),copies=new Set(),players=new Map()
  let positive=0,negative=0
  for(const lead of queue.leads){
    const item=index.get(lead.url)
    if(!item && items.some(i=>i.platform==='Mastodon'&&i.url===lead.url))continue
    if(!item||!origin(item)||postIdentity(item.url)||!item.player||lead.player!==item.player||
       lead.fixture!==item.fixture||!item.author||!item.contentHash||!item.hash||
       !(item.time<cutoff)||urls.has(item.url)||copies.has(item.hash))
      throw Error('Unexpected lead or changed source policy')
    if(lead.status==='positiveLead')positive++
    else if(lead.status==='negativeLead')negative++
    else throw Error('Unknown stance')
    urls.add(item.url)
    copies.add(item.hash)
    authors.add(item.author)
    if(!players.has(item.player))players.set(item.player,new Set())
    players.get(item.player).add(item.author)
  }
  if(positive!==(counts.positiveLead??0)||negative!==(counts.negativeLead??0))
    throw Error('Lead totals disagree')
  return {week,inventory:sky.length,positive,negative,authors:authors.size,
    players:players.size,playersWithTwoAuthors:[...players.values()].filter(s=>s.size>=2).length}
}

if(import.meta.main){
  const root=process.env.FP_PRIVATE_DIR
  if(!root)throw Error('Set FP_PRIVATE_DIR to the private checkpoint directory')
  const read=name=>JSON.parse(readFileSync(join(root,name+'.json'),'utf8'))
  const extra=existsSync(join(root,'aliases.json'))?read('aliases'):{}
  for(const w of [17,18])console.log(JSON.stringify(summarize(w,read('2026-'+w),
    read('mw'+w+'-origin-review'),read('mw'+w+'-origin-summary'),extra)))
}
