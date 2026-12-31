import {confirmedFixtures} from '../src/lib/verified-finish.ts'
import {watchalongs} from './watchalong-comments.mjs'
import {brighton,brightonPost,communityReplies} from './community-replies.mjs'
import {creatorMentions,fixtureTag,officialTags,tagsIn} from './live-discussions.mjs'
import {observeLinks,linkReplies,threadPriority} from './account-watch.mjs'
import {scanThreads,forumReply} from './epl-threads.mjs'
import {scanFeeds,supporterReplies,sampleCoverage,multiMatcher,eventUpdate,localSuggestion} from './epl-feeds.mjs'
import {clubReplies} from './club-replies.mjs'
import {scanForums,isForumRow} from './supporter-forums.mjs'
import {communities} from './community-scan.mjs'
import {discussionPool,leagueTags} from './supporter-threads.mjs'
// Review-only, uncredentialed reads. No client, DB or publication dependency.
import {dictionary, normalize} from './player-coverage.mjs'
import {historicalElements, lineup, matcher, leads} from './history-discovery.mjs'
import {whistle} from './recover-history.mjs'
import {liveUrl} from '../src/lib/round-feeds.ts'
import {day, deadline} from '../src/lib/day-one.ts'
import {suggest} from './football-review.mjs'
import {createHash} from 'node:crypto'
import {setTimeout as pause} from 'node:timers/promises'

const fpl='https://fantasy.premierleague.com/api/'
const espn='https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/'
const tags={ARS:'COYG',AVL:'UTV',BOU:'AFCB',BRE:'BrentfordFC',BHA:'BHAFC',CHE:'CFC',
 COV:'PUSB',CRY:'CPFC',EVE:'EFC',FUL:'FFC',HUL:'HCAFC',IPS:'ITFC',LEE:'LUFC',LIV:'YNWA',
 MCI:'MCFC',MUN:'GGMU',NEW:'NUFC',NFO:'NFFC',TOT:'COYS',SUN:'SAFC'}
const names={ARS:'Arsenal',AVL:'AstonVilla',BOU:'Bournemouth',BRE:'Brentford',BHA:'Brighton',
  CHE:'Chelsea',COV:'CoventryCity',CRY:'CrystalPalace',EVE:'Everton',FUL:'Fulham',HUL:'HullCity',
  IPS:'IpswichTown',LEE:'LeedsUnited',LIV:'Liverpool',MCI:'ManCity',MUN:'ManUtd',NEW:'NewcastleUnited',
  NFO:'NottinghamForest',TOT:'Spurs',SUN:'Sunderland'}
const digest=s=>createHash('sha256').update(s).digest('hex')
const distinct=xs=>new Set(xs).size

export async function read(url){
  const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000)})
  if(!r.ok) throw Error('HTTP '+r.status)
  if(['www.northstandchat.com','www.forestforum.co.uk','glory-glory.co.uk','www.milanworld.net','forum.lephoceen.fr','foros.acb.com'].includes(new URL(url).hostname))return r.text()
  return r.json()
}

export async function timing(games,teams,readJSON,now){
  const finishes={}
  if(!games.length || games.some(g=>!g.finished||!g.kickoff_time)) return null
  const docs=new Map()
  for(const date of new Set(games.map(g=>g.kickoff_time.slice(0,10).replaceAll('-','')))){
    const board=await readJSON(espn+'scoreboard?dates='+date)
    for(const {id} of board.events){
      if(!/^\d+$/.test(id)||docs.has(id)) continue
      const doc=await readJSON(espn+'summary?event='+id)
      if(doc?.header?.id===id) docs.set(id,doc)
    }
  }
  const used=new Set()
  for(const game of games){
    const candidates=[...docs].filter(([,doc])=>whistle(game,teams,doc,now))
    if(candidates.length!==1||used.has(candidates[0][0])) return null
    used.add(candidates[0][0])
    finishes[game.id]=whistle(game,teams,candidates[0][1],now)
  }
  const cutoff=deadline({week:games[0].event,finishes},games)
  return cutoff ? {cutoff,finishes} : null
}

export function decode(platform,p){
  if(platform==='Brighton')return brightonPost(p)?p:undefined
  if(platform==='Forest'||platform==='Glory')return forumReply(platform,p)
  if(platform==='MilanWorld'){
    if(/^https:\/\/www\.milanworld\.net\/posts\/\d+\/$/.test(p?.url)&&p.author&&typeof p.text==='string')return p
    return
  }
  if(platform==='LePhoceen'||platform==='ForosACB')return isForumRow(platform,p)?p:undefined
  if(platform==='Lemmy'||platform==='ForumSCP'){
    const pattern=platform==='Lemmy'?/^https:\/\/lemmy\.world\/comment\/\d+$/:/^https:\/\/www\.forumscp\.com\/t\/83262\/\d+$/
    if(pattern.test(p?.url)&&typeof p.text==='string'&&p.author)return p
    return
  }
  if(platform==='Mastodon'){
    // A federated status may omit url but still carry a canonical ActivityPub URI.
    if(!p?.url && /^https:\/\/[a-z0-9.-]+\/users\/[\w.-]+\/statuses\/\d+$/i.test(p?.uri))p={...p,url:p.uri}
    if(p?.visibility!=='public'||p.reblog||p.edited_at||p.sensitive||p.account?.bot||
      !p.account?.acct||typeof p.content!=='string'||!/^https:\/\/[a-z0-9.-]+\/(?:@[\w.-]+\/\d+|users\/[\w.-]+\/statuses\/\d+)$/i.test(p.url)) return
    return {url:p.url,author:p.account.acct,time:Date.parse(p.created_at),language:p.language,
      text:p.content.replace(/<[^>]*>/g,' ').replace(/&#(?:39|x27);|&apos;/gi, "'").replace(/&\w+;/g,' ').replace(/\s+/g,' ').trim()}
  }
  if(platform!=='Bluesky') return
  // Search and thread APIs return PostView. A feed returns FeedViewPost.
  if(p?.post && !p.uri){
    if(p.reason||p.labels?.length)return
    p=p.post
  }
  if(p?.record?.$type && p.record.$type!=='app.bsky.feed.post')return
  const m=/^at:\/\/(did:(?:plc:[a-z2-7]{24}|web:[a-z0-9-]+(?:\.[a-z0-9-]+)+))\/app\.bsky\.feed\.post\/([a-z0-9]+)$/.exec(p?.uri)
  if(!m||m[1]!==p.author?.did||p.labels?.length||typeof p.record?.text!=='string') return
  return {url:'https://bsky.app/profile/'+m[1]+'/post/'+m[2],author:m[1],
    time:Date.parse(p.record.createdAt),text:p.record.text,language:p.record.langs?.[0]}
}

const transient=new WeakMap()
export function ingest(state,fixture,platform,posts,match,start,end){
  for(const p of posts){
    if(platform==='Mastodon'||platform==='Bluesky')observeLinks(state,fixture,p,start,end)
    // Linked originals are lookup leads, not additional Mastodon reactions.
    if(platform==='Mastodon'&&p?.content){
      const mirrors=leads([p],start,end).flatMap(row=>row.links)
      if(mirrors.length){
        for(const url of mirrors) if(!state.originals.some(o=>o.url===url))
          state.originals.push({url,fixture,observed:Date.parse(p.created_at)})
        state.rejected.mirror++
        continue
      }
    }
    const post=decode(platform,p)
    if(!post||!(post.time>=start&&post.time<end)) {state.rejected.invalid++; continue}
    const {url,text,time}=post
    if(eventUpdate(text)){state.rejected.event=(state.rejected.event??0)+1;continue}
    const previous=state.items.find(x=>x.url===url)
    if(previous){
      if(previous.fixture===fixture&&previous.player===match(text)&&previous.hash===digest(normalize(text)))
        {previous.tags=tagsIn(text); previous.suggestion=suggest(text,previous.language); transient.set(previous,text)}
      state.rejected.repeat++
      continue
    }
    const player=match(text)
    if(!player){state.rejected.unresolved++;continue}
    const hash=digest(normalize(text)),author=digest([state.season,state.week,platform,post.author].join('/'))
    if(state.items.some(x=>x.hash===hash||x.player===player&&x.author===author)){
      state.rejected.copyOrAuthor++;continue
    }
    const lang=String(post.language??'').toLowerCase().split('-')[0]
    const language=/^(en|ar|fr|es|pt|ca|it|ro)$/.test(lang)?lang:'unknown'
    const suggestion=suggest(text,language)
    const item={fixture,platform,url,time,player,language,tags:tagsIn(text),hash,contentHash:digest(text),author,suggestion}
    transient.set(item,text)
    state.items.push(item)
  }
}

export function empty(season,week){
  return {season,week,reviewOnly:true,originals:[],items:[],players:[],sources:{},rejected:{mirror:0,invalid:0,repeat:0,unresolved:0,copyOrAuthor:0}}
}

export async function cycle(boot,games,state,platforms,load=read,now=Date.now(),extra={},modelDir=null,deep=false,onReplay=null,previous=null,archiveRound=null){
  if(!games.length||games.some(g=>g.event!==state.week)) throw Error('Unexpected fixtures')
  const rows=(await load(liveUrl(state.week))).elements
  const elements=historicalElements(games,boot.elements)
  const aliases=dictionary(elements,extra)
  state.registered=elements.length
  const signature=digest(JSON.stringify(games.map(g=>[g.id,g.finished,g.team_h,g.team_a,g.team_h_score,g.team_a_score,g.kickoff_time])))
  if(archiveRound){
    const cutoff=deadline(archiveRound,games)
    if(archiveRound.week!==state.week||!cutoff||cutoff>now)throw Error('Invalid archived timing')
    state.timing={cutoff,finishes:archiveRound.finishes}
  }else if(!state.timing||state.signature!==signature) state.timing=await timing(games,boot.teams,load,now).catch(()=>null)
  state.signature=signature
  const end=Math.min(now,state.timing?.cutoff??now)
  state.players=[]
  state.pending=[]
  const work=[]
  for(const game of games){
    const start=Date.parse(game.kickoff_time)
    if(!game.started||!(start<end)) continue
    let squad
    try {squad=lineup(game,elements,boot.teams,rows)} catch {state.pending.push(game.id); continue}
    const [home,away]=[game.team_h,game.team_a].map(id=>boot.teams.find(t=>t.id===id).short_name)
    // Include both benches in ambiguity checks, but only credit appearances.
    const both=elements.filter(e=>[game.team_h,game.team_a].includes(e.team)).map(e=>({playerId:'fpl-'+e.id}))
    const identify=matcher(both,aliases)
    const multi=multiMatcher(both,aliases,normalize)
    const match=text=>{
      const hit=identify(text.replace(/https?:\/\/\S+|@[\p{L}\p{N}._-]+/gu,' '))
      return squad.some(p=>p.playerId===hit)?hit:undefined
    }
    for(const p of squad) state.players.push({fixture:game.id,id:p.playerId,club:p.clubCode,name:p.name})
    work.push({aliases,multi,codes:[home,away],names:[names[home],names[away]],id:game.id,start,match,finish:Date.parse(state.timing?.finishes?.[game.id]),
      clubTags:[names[home],names[away],tags[home],tags[away]].filter(Boolean).map(t=>t.toLowerCase()),tags:[fixtureTag(home,away),tags[home],tags[away],names[home],names[away],...([home,away].flatMap(code=>({LIV:['LFC'],MUN:['MUFC','RedDevils'],ARS:['AFC','Gunners'],CHE:['KTBFFH'],MCI:['ManCityFC'],TOT:['THFC'],NEW:['ToonArmy'],EVE:['Toffees'],AVL:['AVFC'],LEE:['MOT'],FUL:['FulhamFC'],SUN:['BlackCats']}[code]??[])))].filter(Boolean)})
  }
  state.currentGames=work.map(w=>({
    id:w.id,start:w.start,finish:w.finish||null,active:games.some(g=>g.id===w.id&&g.started&&!g.finished&&!g.finished_provisional),
    tags:[w.tags[0],...officialTags.filter(t=>!t.club||w.codes.includes(t.club)).map(t=>t.tag)].map(t=>t.toLowerCase())
  }))
  // Delete provisional rows outside the actual window or corrected appearance list.
  if(state.accountRefs)state.accountRefs=state.accountRefs.filter(o=>o.observed<end&&work.some(w=>w.id===o.fixture&&w.start<=o.observed))
  state.originals=state.originals.filter(o=>o.observed<end&&work.some(w=>w.id===o.fixture&&w.start<=o.observed))
  state.items=state.items.filter(x=>x.time<end&&work.some(w=>w.id===x.fixture&&w.start<=x.time)
    &&state.players.some(p=>p.fixture===x.fixture&&p.id===x.player))
  for(const stat of Object.values(state.sources)) stat.selected=false
  const retained=d=>d.time<end&&work.some(w=>w.id===d.fixture&&w.start<=d.time)
    &&d.ids.every(id=>state.players.some(p=>p.id===id&&p.fixture===d.fixture))
  state.discussions=(state.discussions??[]).filter(retained)
  state.events=(state.events??[]).filter(retained)
  const used=new Set([...state.discussions,...state.events,...state.items].map(r=>r.url))
  function collect(w,key,posts){
    for(const p of posts){
      const row=decode(key,p)
      if(!row||!(row.time>=w.start&&row.time<end))continue
      if(key==='Bluesky'||key==='Mastodon')observeLinks(state,w.id,p,w.start,end)
      const single=w.match(row.text)
      if(used.has(row.url)&&!state.items.some(x=>x.url===row.url))continue
      const event=eventUpdate(row.text)
      if(single&&!event){
        ingest(state,w.id,key,[p],w.match,w.start,end)
        if(key==='Brighton'&&p.forumReply){
          const item=state.items.find(i=>i.url===row.url&&i.fixture===w.id&&i.hash===digest(normalize(row.text)))
          if(item)item.forumReply=true
        }
        used.add(row.url)
        continue
      }
      if(used.has(row.url))continue
      const ids=single?[single]:w.multi(row.text)
      if(!ids.length||!ids.every(id=>state.players.some(p=>p.fixture===w.id&&p.id===id)))continue
      used.add(row.url)
      const bucket=event?state.events:state.discussions
      bucket.push({ids,url:row.url,time:row.time,fixture:w.id})
    }
  }
  for(const platform of platforms){
    if(['CommunityReplies','Brighton','Watchalongs'].includes(platform))continue
    if(platform==='EPLThreads'){
      Object.assign(state.sources,await scanThreads(work,end,async url=>{
        if(load===read)await pause(1500)
        return load(url)
      },now,(w,key,post)=>collect(w,key,[post]),deep))
      continue
    }
    if(platform==='EPLFeeds'){
      state.sources.EPLFeeds=await scanFeeds(work,end,async url=>{
        if(load===read)await pause(800)
        return load(url)
      },now,decode,(w,posts)=>collect(w,'Bluesky',posts),deep)
      continue
    }
    if(platform==='Communities'||platform==='Clubs'){
      Object.assign(state.sources,await clubReplies(work,end,async url=>{
        if(load===read)await pause(1000)
        return load(url)
      },now,decode,(w,key,row)=>ingest(state,w.id,key,[row],w.match,w.start,end)))
      if(platform==='Clubs')continue
    }
    if(platform==='Communities'||platform==='Forums'){
      Object.assign(state.sources,await scanForums(work,end,async url=>{
        if(load===read)await pause(1000)
        return load(url)
      },now,(w,key,row)=>ingest(state,w.id,key,[row],w.match,w.start,end)))
      if(platform==='Forums')continue
      const result=await communities(work,end,async url=>{
        if(load===read)await pause(650)
        return load(url)
      },now,(w,key,row)=>ingest(state,w.id,key,[row],w.match,w.start,end))
      Object.assign(state.sources,result)
      continue
    }
    if(!['Bluesky','Mastodon'].includes(platform)) throw Error('Unknown source')
    const stat=state.sources[platform]??={lastSuccess:null}
    Object.assign(stat,{ok:0,failed:0,error:null,received:0})
    stat.selected=true
    const pool=discussionPool(decode,end)
    let stopped=false
    const shared=new Map()
    stat.matchWindows=0
    stat.extraPages=0
    stat.threads=0
    const fetchPage=async url=>{
      if(load===read) await pause(600)
      return load(url)
    }
    source: for(const w of work) for(const tag of [...w.tags,...(platform==='Mastodon'?leagueTags:['FediFC','PremierLeague'])]){
      const url=platform==='Mastodon'
        ?'https://mastodon.social/api/v1/timelines/tag/'+encodeURIComponent(tag)+'?limit=40&max_id='+(BigInt(end)<<16n)
        :'https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?'+new URLSearchParams({
          q:'#'+tag,sort:'latest',limit:'100',since:new Date(w.start).toISOString(),until:new Date(end).toISOString()})
      try{
        const accept=posts=>{
          if(!Array.isArray(posts)) throw Error('Bad response')
          pool.observe(w,posts)
          ingest(state,w.id,platform,posts,w.match,w.start,end)
          stat.received+=posts.length
          stat.ok++
          stat.lastSuccess=now
        }
        // League-wide tags are fetched once. Require the actual fixture hashtag
        // before applying player matching so overlapping games stay separate.
        if(leagueTags.includes(tag)){
          const key=platform==='Mastodon'?tag:url
          if(!shared.has(key)){
            const result=await fetchPage(url)
            const rows=platform==='Mastodon'?result:result.posts
            if(!Array.isArray(rows)) throw Error('Bad response')
            shared.set(key,rows)
            stat.received+=rows.length
            stat.ok++
            stat.lastSuccess=now
          }
          const fixtureTag=new RegExp('#\\s*'+w.tags[0]+'(?![a-z0-9_])','i')
          const specific=platform==='Mastodon'?pool.observe(w,shared.get(key),true):shared.get(key).filter(p=>fixtureTag.test(decode(platform,p)?.text.normalize('NFKC')??''))
          ingest(state,w.id,platform,specific,w.match,w.start,end)
          continue
        }
        const data=await fetchPage(url)
        if(platform==='Bluesky'){accept(data.posts);continue}
        accept(data)
        // One older page per full tag and one active public thread per fixture.
        // Use only local numeric IDs on the fixed host, never a remote Link URL.
        const last=data.at(-1)
        if(data.length===40 && /^\d{1,24}$/.test(last?.id) &&
           Date.parse(last.created_at)>w.start && BigInt(last.id)<(BigInt(end)<<16n)){
          const older=await fetchPage(url.replace(/max_id=\d+$/, 'max_id='+last.id))
          accept(older)
          stat.extraPages++
        }
        // Busy club tags can bury match reactions by the time the round ends.
        // Sample the first three hours again only when the first page misses them.
        const boundary=w.start+3*3600000
        if(tag!==w.tags[0]&&end>boundary&&data.length===40&&
           data.some(p=>Date.parse(p.created_at)>=boundary)&&!data.some(p=>Date.parse(p.created_at)>=w.start&&Date.parse(p.created_at)<boundary)){
          const early=await fetchPage(url.replace(/max_id=\d+$/, 'max_id='+(BigInt(boundary)<<16n)))
          accept(early.filter(p=>Date.parse(p.created_at)<boundary))
          stat.matchWindows++
        }
      }catch(err){
        stat.failed++
        stat.error=/^HTTP \d{3}$/.test(err.message)?err.message:'unavailable'
        if(/^HTTP (401|403|429)$/.test(stat.error)||stat.failed>=3) {stopped=true;break source}
      }
    }
    if(platform==='Mastodon'&&!stopped){
      const selected=pool.select(threadPriority(state,now,previous))
      for(const parent of selected){
        try{
          const thread=await fetchPage('https://mastodon.social/api/v1/statuses/'+parent.p.id+'/context')
          const replies=pool.accept(parent,thread)
          const {w}=parent
          ingest(state,w.id,platform,replies,w.match,w.start,end)
          linkReplies(state,parent,replies)
          stat.ok++
          stat.received+=replies.length
          stat.lastSuccess=now
        }catch(err){
          stat.failed++
          stat.error=/^HTTP \d{3}$/.test(err.message)?err.message:'unavailable'
          if(/^HTTP (401|403|429)$/.test(stat.error)||stat.failed>=3)break
        }
      }
      stat.threads=pool.stats.threads
      stat.discussion=pool.stats
    }else delete stat.discussion
  }
  const bounded=async url=>{
    if(load===read)await pause(1100)
    return load(url)
  }
  if(platforms.includes('Watchalongs'))
    state.sources.YouTube=await watchalongs(work,end,process.env.FP_YOUTUBE_KEY,undefined,process.env.FP_YOUTUBE_READ_TOKEN)
  if(platforms.includes('EPLThreads')||platforms.includes('Brighton'))
    state.sources.Brighton=await brighton(work,end,bounded,collect,deep)
  if(platforms.includes('EPLFeeds')||platforms.includes('CommunityReplies'))
    state.sources.CommunityReplies=await communityReplies(work,state,end,bounded,decode,collect)
  if(deep&&platforms.includes('EPLFeeds')&&!/^HTTP (401|403|429)$/.test(state.sources.EPLFeeds.error)){
    state.sources.SupporterReplies=await supporterReplies(work,state,end,async url=>{
      if(load===read)await pause(900)
      return load(url)
    },decode,(w,posts)=>collect(w,'Bluesky',posts))
  }
  if(modelDir){
    const {localModel,reviewPost}=await import('./football-ml/match-review.mjs')
    const infer=await localModel(modelDir)
    state.model={processed:0,agreement:0}
    for(const item of state.items){
      const text=transient.get(item)
      if(!text) continue
      Object.assign(item,await localSuggestion(text,item.language,infer,reviewPost))
      state.model.processed++
      if(item.reason?.startsWith('agreement')) state.model.agreement++
    }
  }
  if(platforms.includes('Mastodon')||platforms.includes('Bluesky'))
    state.creatorMentions=await creatorMentions(state,work,now,load,undefined,previous)
  if(onReplay)await onReplay({work,textOf:item=>transient.get(item)})
  state.checked=now
  return state
}

export async function calendar(load=read){
  const [boot,fixtures]=await Promise.all([load(fpl+'bootstrap-static/'),load(fpl+'fixtures/')])
  const season=Number(boot.events.find(e=>e.id===1)?.deadline_time?.slice(0,4))
  if(!Number.isInteger(season)||season<2020||!fixtures.length) throw Error('Missing calendar')
  return {boot,fixtures:season===2026?confirmedFixtures(fixtures):fixtures,season}
}

export function coverage(state){
  return {discovery:sampleCoverage(state),week:state.week,registered:state.registered,played:distinct(state.players.map(p=>p.id)),
    mentioned:distinct(state.items.map(x=>x.player)),links:distinct(state.items.map(x=>x.url)),
    clubs:distinct(state.players.filter(p=>state.items.some(x=>x.player===p.id)).map(p=>p.club)),
    originals:state.originals.length,pending:state.pending,cutoff:state.timing?.cutoff??null,sources:state.sources}
}
export const clubTag=code=>tags[code]
