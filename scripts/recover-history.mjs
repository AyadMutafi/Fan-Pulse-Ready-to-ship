// Node 24. Read-only public feeds. Approved Reddit is optional and never implicit.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { createHash } from 'node:crypto'
import { check, collect, windowFor } from './historical-window.mjs'
import { club, performance, liveUrl } from '../src/lib/round-feeds.ts'
import { historicalElements, lineup, matcher, isAnchor } from './history-discovery.mjs'
import { dictionary } from './player-coverage.mjs'
import additions from '../docs/research/reviewed-history-x.json' with {type:'json'}
import { attribute, socialWeek } from '../src/lib/social-week.ts'
import { postIdentity } from '../src/lib/fan-xi.ts'
import { hasEvidence } from '../src/lib/fan-rating.ts'
import { decodeSnowflakeDate, extractStatusIdFromXUrl } from '../src/lib/validate-x-url.ts'
import { buildPool, pickBoards } from '../src/lib/day-one.ts'
import { publishedFanWeeks } from '../src/lib/published-fan-weeks.ts'
import { homeBoards } from '../src/lib/home-boards.ts'
import archive from '../src/lib/epl-match-ratings-mw15.json' with {type:'json'}
import watch from '../src/lib/epl-watchlist-mw14.json' with {type:'json'}
import inventory from '../docs/research/mw1-15-reddit.json' with {type:'json'}
import reviewed from '../docs/research/reviewed-x-excerpts.json' with {type:'json'}

const fpl = 'https://fantasy.premierleague.com/api/'
const espn = 'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/'
const digest = value => createHash('sha256').update(value).digest('hex')
const norm = name => name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'')

export function whistle(game, teams, doc, now = Date.now()) {
  const h = doc?.header
  const c = h?.competitions?.[0]
  if (h?.league?.slug !== 'eng.1' || h.competitions?.length !== 1 || !game.finished ||
      c?.status?.type?.name !== 'STATUS_FULL_TIME' || c.status.type.completed !== true ||
      Date.parse(c.date) !== Date.parse(game.kickoff_time) ||
      c.competitors?.length !== 2) return null
  for (const [side,key] of [['home','team_h'],['away','team_a']]) {
    const team = teams.find(t=>t.id===game[key])
    const other = c.competitors.find(t=>t.homeAway===side)
    if (!team || !other?.team?.displayName || club(team.name)!==club(other.team.displayName) ||
        !Number.isInteger(game[key+'_score']) || String(game[key+'_score'])!==other.score) return null
  }
  const ends = doc.keyEvents?.filter(e=>e.type?.type==='end-regular-time' && e.period?.number===2)
  const time = ends?.[0]?.wallclock
  if (ends?.length!==1 || !time?.endsWith('Z') || !(Date.parse(time)>Date.parse(c.date) && Date.parse(time)<=now)) return null
  // Some summaries mark general clock coverage incomplete. Require the
  // explicit same play ID and UTC in second-half commentary in that case.
  if (!doc.wallclockAvailable && !doc.commentary?.some(e=>e.play?.id && e.play.id===ends[0].id &&
    e.play.wallclock===time && e.text?.startsWith('Second Half ends,'))) return null
  return time
}

// The status ID supplies time only. Require a matching public embed, author,
// previously reviewed stance and a short verbatim player-specific excerpt.
export function verifyX(row, embed, window, excerpt) {
  const id = extractStatusIdFromXUrl(row.url)
  if (!id || !hasEvidence(row.url) || !window || !excerpt || excerpt.split(/\s+/).length>10) return
  const time = decodeSnowflakeDate(id)?.getTime()
  const user = /^https:\/\/x\.com\/(\w+)\/status\/\d+$/.exec(row.url)?.[1]
  if (!user || !(time>=window.start && time<window.end) ||
      new Date(time).toISOString().slice(0,10)!==row.date ||
      embed?.provider_name!=='X' || embed.url!==row.url ||
      embed.author_url?.toLowerCase()!=='https://x.com/'+user.toLowerCase()) return
  const body = embed.html?.match(/<p\b[^>]*>([\s\S]*?)<\/p>/)?.[1]
    ?.replace(/<br\s*\/?>/gi,' ').replace(/<[^>]+>/g,'').replace(/&#39;/g,"'").replace(/&amp;/g,'&')
  const stance = new Map([['positive',1],['mixed',0],['critical',-1]]).get(row.label)
  if (stance===undefined || !body?.includes(excerpt)) return
  return {url:row.url,authorKey:digest('x:'+user.toLowerCase()),stance,excerpt}
}

// Only individually reviewed fan posts enter this path. Neither timeline text
// nor the classifier's first-pass prediction can authorize a player score.
export async function reviewedPosts(records, game, squad, aliases, end, load) {
  const start=Date.parse(game.kickoff_time)
  const match=matcher(squad,aliases)
  const result=[]
  for(const row of records) {
    if(row.fixture!==game.id || row.week!==game.event || row.role!=='supporter' ||
       typeof row.excerpt!=='string' || !row.excerpt.trim() || typeof row.url!=='string') continue
    const id=extractStatusIdFromXUrl(row.url)
    const player=squad.find(p=>p.playerId===row.playerId)
    if(!id || !player || isAnchor(row.url) || match(row.excerpt)!==row.playerId) continue
    const embed=await load('x'+id,'https://publish.x.com/oembed?url='+encodeURIComponent(row.url)+'&omit_script=true')
    const post=verifyX(row,embed,{start,end},row.excerpt)
    if(post) result.push({player,post})
  }
  return result
}

async function read(key,url) {
  if (process.env.FP_REPLAY) {
    try { return JSON.parse(readFileSync(join(process.env.FP_REPLAY,key),'utf8')) } catch { return null }
  }
  await pause(350)
  const r = await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)})
  if (!r.ok) throw Error(key+' HTTP '+r.status)
  return r.json()
}
async function run() {
  const fixtures = await read('f',fpl+'fixtures/')
  const {teams,elements:current} = await read('b',fpl+'bootstrap-static/')
  const codes = new Map(teams.map(t=>[t.id,{code:t.short_name}]))
  const dates = new Set(fixtures.filter(g=>g.event>=1 && g.event<=15).map(g=>g.kickoff_time.slice(0,10).replaceAll('-','')))
  const docs = new Map()
  for(const date of dates) {
    const board = await read('d'+date,espn+'scoreboard?dates='+date)
    for(const {id} of board?.events ?? []) {
      if(!/^\d+$/.test(id) || docs.has(id)) continue
      const doc = await read('s'+id,espn+'summary?event='+id)
      if(doc?.header?.id===id) docs.set(id,doc)
    }
  }
  const timing = {fixtures,teams,rounds:[]}
  const report = []
  const recovered = []
  const ids = inventory.comments.map(c=>c.comment.split('/').at(-2))
  const approved = process.argv.includes('--reddit')
  const listing = approved ? await collect(ids,process.env) : null
  const posts = listing?.data.children.filter(c=>c.kind==='t1').map(c=>c.data) ?? []
  const seen = new Set()
  for(let week=1;week<=15;week++) {
    const games = fixtures.filter(g=>g.event===week)
    const elements=historicalElements(games,current)
    const aliases=dictionary(elements)
    const round = {week,finishes:{}}
    timing.rounds.push(round)
    const sources = {}
    for(const game of games) {
      const hits = [...docs].filter(([,doc])=>whistle(game,teams,doc))
      if(hits.length!==1) continue
      const [id,doc] = hits[0]
      round.finishes[game.id]=whistle(game,teams,doc)
      sources[game.id]=id
    }
    const stats = {week,finishes:round.finishes,espn:sources,reddit:0,verifiedReddit:0,x:0,verifiedX:0}
    const rows = (await read('l'+week,liveUrl(week)))?.elements ?? []
    const team = id=>teams.find(t=>t.id===id).name
    const window = g=>windowFor({week,fixtureDate:g.kickoff_time.slice(0,10),opponent:team(g.team_a)},team(g.team_h),timing)
    const end = games.length===10 && games.every(window) ? window(games[0]).end : null
    stats.cutoff=end ? new Date(end).toISOString() : null
    const selected = new Map()
    function add(player,post) {
      const id = postIdentity(post.url)?.id
      const key = digest(post.excerpt.toLowerCase().replace(/\s+/g,' '))
      if (!id || !hasEvidence(post.url) || seen.has(id) || seen.has(key)) return
      const entry = selected.get(player.playerId) ?? {...player,posts:[]}
      if(entry.posts.some(p=>p.authorKey===post.authorKey)) return
      seen.add(id); seen.add(key)
      entry.posts.push(post)
      selected.set(player.playerId,entry)
    }
    const squads=new Map()
    if(end) for(const game of games) {
      const squad=lineup(game,elements,teams,rows)
      squads.set(game.id,squad)
      const hits=await reviewedPosts(additions,game,squad,aliases,end,read)
      stats.x+=additions.filter(p=>p.fixture===game.id && p.week===week).length
      for(const {player,post} of hits){stats.verifiedX++;add(player,post)}
    }
    for(const person of archive.players) for(const match of person.matches) {
      if(match.week!==week || match.minutes<=0) continue
      const sample=watch.find(p=>p.name===person.name && p.club===person.club)
      const reactions=sample?.fixtures.find(f=>f.date===match.date && f.opponent.split(' · ')[0]===match.opponent)?.reactions ?? []
      const comments=inventory.comments.filter(c=>c.week===week && c.playerId===person.playerId &&
        c.fixtureDate===match.date && c.opponent===match.opponent)
      stats.reddit+=comments.length
      stats.x+=reactions.length
      const span=windowFor({week,fixtureDate:match.date,opponent:match.opponent},person.club,timing)
      if(!span || !end) continue
      const game=games.find(g=>Date.parse(g.kickoff_time)===span.start &&
        [team(g.team_h),team(g.team_a)].some(n=>club(n)===club(person.club)))
      const squad=squads.get(game.id)
      const players=squad.filter(p=>p.clubCode===codes.get(teams.find(t=>club(t.name)===club(person.club)).id).code &&
        (norm(p.name)===norm(person.name) || p.aliases.some(a=>norm(a)===norm(person.name)) ||
        (person.name==='Bruno Fernandes' && p.name==='Bruno Borges Fernandes')))
      if(players.length!==1) continue
      const player=players[0]
      for(const row of reactions) {
        const id=extractStatusIdFromXUrl(row.url)
        if(!id || !reviewed[id]) continue
        const embed=await read('x'+id,'https://publish.x.com/oembed?url='+encodeURIComponent(row.url)+'&omit_script=true')
        const post=verifyX(row,embed,span,reviewed[id])
        if(post){stats.verifiedX++;add(player,post)}
      }
      for(const row of comments) {
        const found=posts.filter(p=>p.id===row.comment.split('/').at(-2))
        if(found.length!==1 || check(row,found[0],span).status!=='in-window') continue
        stats.verifiedReddit++
        const p=found[0]
        const hit=attribute({url:row.comment,text:p.body,author:p.author,time:p.created_utc*1000},squad,span.start,end)
        if(hit?.player.playerId===player.playerId) add(player,hit.post)
      }
    }
    if(approved && end && rows.length) {
      // Expand to both teams in every fixture. No X credentials or paid reads.
      const env={...process.env,X_BEARER_TOKEN:'',FANPULSE_X_MONTHLY_POSTS:'0'}
      const extra=await socialWeek(week,games,teams,elements,codes,rows,end,env,async()=>false)
      for(const p of extra?.players ?? []) for(const post of p.posts) add(p,post)
    }
    const edition={matchweek:week,publishedAt:stats.cutoff,players:[...selected.values()].map(({aliases,...p})=>p)}
    const ratings=performance(edition,games,elements,codes,rows)
    // Keep exact reviewed identities stable across the historical and MW16 editions.
    for (const player of edition.players) {
      const known = new Set(publishedFanWeeks.flatMap(e=>e.players).filter(p=>
        p.clubCode===player.clubCode && norm(p.name)===norm(player.name)).map(p=>p.playerId))
      if (known.size!==1) continue
      const [canonical]=known
      if (canonical===player.playerId) continue
      if (ratings[player.playerId]) {
        ratings[canonical]=ratings[player.playerId]
        delete ratings[player.playerId]
      }
      player.playerId=canonical
    }
    const pool=buildPool(edition,{...round,ratings},[])
    const {totw,flops}=pickBoards(pool)
    report.push({...stats,eligible:pool.length,top:pool.length>=5 ? homeBoards(pool).hyped.length : 0,totw:totw.length,flops:flops.length})
    if(pool.length && end) recovered.push({edition,round:{...round,ratings}})
  }
  console.table(report.map(({espn,finishes,...s})=>({...s,ft:Object.keys(finishes).length})))
  if(process.argv.includes('--stage')) {
    const previous=JSON.parse(readFileSync('src/lib/recovered-weeks.json','utf8'))
    const urls = list=>list.flatMap(r=>r.edition.players.flatMap(p=>p.posts.map(x=>x.url)))
    const current = new Set(urls(recovered))
    if (urls(previous).some(url=>!current.has(url))) throw Error('Evidence regression. Review unavailable sources before replacing history.')
    if(report.some(r=>!r.cutoff)) throw Error('Incomplete timing. Refusing to replace reviewed inputs')
    writeFileSync('docs/research/history-audit.json',JSON.stringify(report,null,2)+'\n')
    writeFileSync('src/lib/recovered-weeks.json',JSON.stringify(recovered,null,2)+'\n')
  }
}
if(import.meta.main) await run()
