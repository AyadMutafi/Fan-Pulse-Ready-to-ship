import {discussionSource,linkedOriginals} from './free-evidence.mjs'
import {liveItems} from './live-discussions.mjs'
import {accountReport} from './account-watch.mjs'
// Run on an existing private computer with Node 24. Never upload this directory.
import {existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync, realpathSync, unlinkSync} from 'node:fs'
import {join, resolve, sep} from 'node:path'
import {homedir} from 'node:os'
import {setTimeout as pause} from 'node:timers/promises'
import {calendar,cycle,coverage,empty} from './free-round.mjs'
import {verifyCheckpoint,fingerprint} from './candidate-audit.mjs'
import {day} from '../src/lib/day-one.ts'
import {publishedFanWeeks} from '../src/lib/published-fan-weeks.ts'
import recovered from '../src/lib/recovered-weeks.json' with {type:'json'}

const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const stamp=t=>t?new Date(t).toISOString().slice(0,16).replace('T',' '):'—'
const table=(titles,rows)=>'<div><table><thead><tr>'+titles.map(t=>'<th>'+esc(t)+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const count=(xs,f)=>xs.filter(f).length
const unique=xs=>new Set(xs).size

export function currentAudit(state){
  const a=state.audit
  if(a?.version===1&&a.reviewOnly===true&&a.rows?.length===state.items.length&&a.fingerprint===fingerprint(state))return a
}
export function due(state,now,model){
  if(state.reviewOnly!==true||!state.items?.length||!state.timing?.cutoff||state.pending?.length||
    !(state.checked>=state.timing.cutoff&&state.checked<=now)||now-state.checked>14*day)return false
  const a=currentAudit(state)
  return !a||!!model&&!a.model||((a.failures||a.replayFailures)&&a.attempts<3&&now-a.checked>=3600000)
}
function auditPanel(a){
  if(!a)return '<p>Awaiting a closed round and a second source read.</p>'
  return `<h3>Independent source checks · ${stamp(a.checked)} UTC</h3>
    <p>${a.matched}/${a.links} matched · ${a.normalizedOnly} with normalized text only · ${a.links-a.matched} unconfirmed, including ${a.excludedAccounts} links excluded for account labels.
    Matched players: ${a.matchedPlayers}/${a.participants}. Private sentiment suggestions: ${a.suggestedPlayers}/${a.participants}.
    80% needs ${a.target} players · ${Math.max(0,a.target-a.suggestedPlayers)} short on private sentiment.</p>
    <p>Players with a source on the publication allowlist: ${a.allowlistedPlayers}. These checks grant no ranking credit.
    ${a.model?'Local model and rules':'Rules only'} · ${a.replayFailures+a.failures} source read errors.</p>
    ${table(['Source','Candidates','Matches','Suggestions'],Object.entries(a.sources).map(([k,v])=>[k,v.candidates,v.matched,v.suggested]))}`
}

function watchPanel(state,aggregate,now,previous){
  const {rows,matched,suggestions}=accountReport(state,now,previous)
  const live=liveItems(state,now)
  const mentions=(state.creatorMentions??[]).filter(r=>now>=r.time&&now-r.time<900000&&state.currentGames?.some(g=>g.id===r.fixture&&g.active))
  const recent=rows.filter(a=>a.recent)
  const sources=rows=>table(['Source','Priority','Fixtures','Player mentions','Mirror replies','Focus','Match stream UTC','References','Channels'],rows.map(a=>[
    a.name,a.priority,a.activity,a.mentions,a.replies,a.focus,a.watchalong?.start.slice(0,16)??'—',a.count,
    Object.entries(a.profiles).map(([p,r])=>p+' @'+r.handle).join(' · ')
  ]))
  return `<h3>Latest tagged player mentions · ${live.length}</h3>
    <p>15 minutes ending ${stamp(now)} UTC · ongoing fixtures only. These are discovery leads.</p>
    ${aggregate||!live.length?'':table(['UTC','Player','Source','Post'],live.map(p=>[stamp(p.time),state.players.find(r=>r.id===p.player)?.name,p.platform,p.url]))}
    <p>Fresh X commentary naming a player · ${mentions.length} · context only</p>
    ${aggregate||!mentions.length?'':table(['UTC','Creator','Player','Original'],mentions.map(m=>[stamp(m.time),m.name,state.players.find(r=>r.id===m.player)?.name,m.url]))}
    <details><summary>${recent.length} recent YouTube watchalongs · ${rows.length} distinct sources · ${matched} linked posts this round</summary>
    <p>Seven days of activity. Priority counts distinct fixtures, player-fixture pairs and qualifying replies to public Mastodon mirrors. Zero means no qualifying observations here. No direct timeline access or ranking credit.</p>
    ${aggregate?'':sources(rows.filter(a=>a.priority))+'<details><summary>Other sources · no recent activity observed</summary>'+sources(rows.filter(a=>!a.priority))+'</details>'}
    ${!aggregate&&suggestions.length?'<h3>Repeated sources to review</h3>'+table(['Platform','Account','Distinct links'],suggestions):''}
    </details>`
}

function originPanel(report){
  if (!report?.reviewOnly || ![17,18].includes(report.week) || !report.counts) return ''
  const rows = ['Mastodon','Bluesky'].flatMap(name=>
    Object.entries(report.counts[name]??{}).map(([reason,n])=>[name,reason,n]))
  return `<h2>MW${report.week} · Original post checks</h2>
    <p>Inventory · ${stamp(Date.parse(report.asOf))} UTC · Last origin read · ${stamp(Date.parse(report.lastRead))} UTC · ${report.cutoff?'Cutoff known':'Provisional window'}.
    Leads require review. No ranking credit. Matched posts do not establish that an author is a supporter.</p>
    ${table(['Source','Result','Posts'],rows)}`
}

// Counts only. Never echo checkpoint keys, account handles or source bodies.
export function reviewRow(state){
  const pool=linkedOriginals(state)
  const candidates=pool.filter(row=>!discussionSource(row.url))
  const signature=JSON.stringify(candidates.map(row=>[row.fixture,row.url]))
  const review=state.auditVersion===3 && state.review?.version===3 && state.review.signature===signature ? state.review:null
  const results=Object.values(review?.results??{})
  const checked=results.reduce((n,r)=>n+Object.values(r.reasons??{}).reduce((a,b)=>a+b,0),0)
  const manual=results.reduce((n,r)=>n+(r.reasons?.manualReview??0),0)
  const failures=p=>p?Object.keys(p.failures??{}).length:'—'
  return [state.week,pool.length,pool.length-candidates.length,checked,
    Math.max(0,candidates.length-checked),checked?manual:'—',
    failures(state.progress),failures(review?.progress)]
}

function recoveryPanel(checkpoints){
  if(!checkpoints.length)return ''
  const rows=checkpoints.map(reviewRow).sort((a,b)=>b[0]-a[0])
  return `<h2>Linked X originals · recovery</h2>
  <p>Discussion accounts can lead to replies but earn no credit. Remaining counts exclude those accounts.
  Checks reflect saved archive batches only. Standalone checks of MW17–18 do not update these counts.
  Failed pages and batches include outstanding retries. A dash means no result recorded.</p>
  ${table(['MW','Links','Discussion accounts','Checked','Remaining','For review','Failed pages','Failed batches'],rows)}`
}

export function dashboard(states,errors=[],now=Date.now(),aggregate=false,origins=null,checkpoints=[]){
  const editions=[...recovered.map(r=>r.edition),...publishedFanWeeks]
  const archive=Array.from({length:16},(_,i)=>{
    const players=editions.filter(e=>e.matchweek===i+1).flatMap(e=>e.players)
    const urls=players.flatMap(p=>p.posts.map(x=>x.url))
    return [i+1,unique(urls.filter(u=>u.includes('reddit.com/'))),unique(urls.filter(u=>u.includes('x.com/'))),
      unique(players.map(p=>p.playerId)),urls.length]
  })
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <title>FanPulse · Collection health</title><style>
  body{font:15px system-ui;background:#101317;color:#edf5f4;margin:4% auto;max-width:1060px;padding:16px}
  div{overflow:auto;border-radius:12px;margin-bottom:18px}table{border-collapse:collapse;width:100%;background:#1c2227}
  td,th{padding:10px;text-align:left;white-space:nowrap;border-bottom:1px solid #333b40}h2,th{color:#58e6b7}
  p{line-height:1.6}strong{color:#ffbd73}</style>
  <h1>FanPulse · Collection health</h1>
  <p>Private review · UTC ${stamp(now)} · Paid API calls by this worker this month: 0 by design. External account charges are unmonitored.</p>
  ${errors.map(e=>'<strong>'+esc(e)+'</strong>').join(' ')}
  <h2>2026/27 · Stored evidence</h2><p>Counts from the checked-out archive and published editions. No app votes or discovery leads. A post can mention several players.</p>
  ${table(['MW','Reddit','X','Players','Mentions'],archive)}
  ${[origins].flat().map(originPanel).join('')}
  ${recoveryPanel(checkpoints)}
  <h2>Discovery only</h2><p>No ranking credit. Up to three Mastodon pages per hashtag and up to three public threads per fixture. Duplicate and rejection totals count observations across polls. Language counts use source metadata. Untagged posts require a unique language cue and model agreement for local suggestions. Below 30 mentions is an early sample.</p>
  ${table(['MW','Sample','Links','Players','Clubs','Local suggestions','X leads'],states.map(s=>{
    const c=coverage(s)
    return [s.week,s.checked?'Live scan':'Archive replay',c.links,c.mentioned,c.clubs,count(s.items,x=>x.suggestion!=='review'),c.originals]
  }))}
  <p>X leads are linked originals before checking player relevance. Local suggestions require review. No source text or author identifiers appear in the aggregate report.</p>
  ${states.map(s=>{
    const c=coverage(s)
    const audit=currentAudit(s)
    const d=c.discovery
    const yt=s.sources.YouTube
    const discussion=s.sources.Mastodon?.discussion
    const langs=[...new Set(s.items.map(x=>x.language))]
    return `<h2>${s.season} · MW${s.week}</h2>
    <p>${s.model?'Local model · '+s.model.processed+' processed · '+s.model.agreement+' agreed':'Rules only'}</p>
    ${yt?'<p>YouTube · '+yt.videos+' listed watchalongs · '+esc(yt.error??'sampled')+(yt.ok>1?' · '+yt.received+' messages including '+yt.chat+' chat messages and '+yt.replies+' replies · '+yt.mentions+' author/player pairs · '+yt.suggestions+' local suggestions':' · discussion count unavailable')+'</p>':''}
    ${s.sources.Brighton?.selected?'<p>North Stand Chat scan · '+s.sources.Brighton.received+' posts · '+s.sources.Brighton.replies+' linked replies before player filtering</p>':''}
    ${s.sources.CommunityReplies?.selected?'<p>Bluesky scan · '+s.sources.CommunityReplies.threads+' threads · '+s.sources.CommunityReplies.received+' direct replies before player filtering</p>':''}
    <p>Supporter threads · ${count(s.items,x=>x.directReply)} same-player Bluesky replies · ${count(s.items,x=>x.platform==='Brighton')} single-player North Stand Chat posts including ${count(s.items,x=>x.forumReply)} linked replies. Separate from X mirror replies.</p>
    <p>Raw name matches (including event notices): ${d.all}/${d.participants}. After event filtering: ${d.matched} · ${d.single} with individual links · ${d.suggested} with local sentiment suggestions.
    ${d.completeRoster?'80% requires '+d.target+' players · '+d.shortfall+' short on filtered mentions · '+(Math.max(0,d.target-d.suggested))+' short on local suggestions':'Waiting for a complete roster'}. Multi-player discussions never generate sentiment. No ranking credit.</p>
    ${auditPanel(audit)}
    <p>Verified coverage must be checked in the published pool. No counts on this discovery panel qualify for scoring.</p>
    <p>Last scan ${stamp(s.checked)} · Day+1 ${c.cutoff?stamp(c.cutoff):'<strong>unconfirmed</strong>'} · Pending fixture IDs ${esc(s.pending.join(', ')||'none')}<br>
    ${c.links} distinct candidates · ${c.mentioned} of ${c.played} participating players mentioned · ${c.registered} registered · ${c.clubs} clubs mentioned · ${c.originals} linked X originals awaiting verification</p>
    ${table(['Source','Links','Extra pages','Threads','Reads','Errors','Latest status','Last success'],Object.entries({Mastodon:{ok:0,failed:0},Bluesky:{ok:0,failed:0},...s.sources}).map(([key,v])=>
      [key==='Bluesky'?'Bluesky (total links, search status)':key==='ClubFeeds'?'Bluesky (club feeds)':key,key==='YouTube'?'Aggregate only':key==='CommunityReplies'?'See Bluesky':key==='ArabicTags'?'See Mastodon':['ClubFeeds','EPLFeeds','SupporterReplies'].includes(key)?'See Bluesky':count(s.items,x=>x.platform===key),v.extraPages??0,v.threads??0,v.ok,v.failed,v.error??(v.selected?(v.ok?'sampled':'idle'):'disabled'),stamp(v.lastSuccess)]))}
    ${table(['Community','In sample','Unassigned','After FT (assigned)','Language metadata'],Object.entries(s.sources).filter(([,v])=>v.selected&&v.byLanguage).map(([key,v])=>[key,v.received,v.unassigned??'—',v.postMatch,Object.entries(v.byLanguage).map(([l,n])=>l+' '+n).join(', ')||'—']))}
    <p>LePhoceen (French forum) and ForosACB (Spanish forum) count dated thread posts, including off-topic replies. Only unique fixture and player matches enter review. ClubFeeds candidates use canonical Bluesky links. Forum language does not establish comment language.</p>
    ${watchPanel(s,aggregate,now,states.find(p=>p.season===s.season&&p.week===s.week-1))}
    ${discussion?`<p>Latest scan · ${discussion.replies} distinct public Mastodon replies, including ${discussion.postMatch} after confirmed full time. Replies can lack a player name. Languages use source metadata.</p>
    ${table(['Language','Public replies'],Object.entries(discussion.byLanguage))}` : ''}
    ${table(['Rejected observations','Count'],Object.entries(s.rejected))}
    ${table(['Language','Links','Needs review / abstained'],langs.map(l=>[l,count(s.items,x=>x.language===l),count(s.items,x=>x.language===l&&x.suggestion==='review')]))}
    ${aggregate?'':`<details><summary>Multiple players · no individual sentiment</summary>${table(['Players','UTC','Link'],(s.discussions??[]).map(r=>[r.ids.map(id=>s.players.find(p=>p.id===id)?.name).join(', '),stamp(r.time),r.url]))}</details>`}
    ${aggregate?'':`<details><summary>Review queue · unverified links</summary>${table(['Player','Source','UTC','Initial suggestion','Source check','Checked suggestion','Reason','Link'],s.items.map((x,i)=>[s.players.find(p=>p.id===x.player)?.name,x.platform,stamp(x.time),x.suggestion,audit?.rows[i]?.status??'pending',audit?.rows[i]?.suggestion??'—',audit?.rows[i]?.reason??x.reason??'—',x.url]))}</details>`}
    <details><summary>Players by club and fixture</summary>${table(['Club','Player','Fixture','Mentions','Sample'],s.players.slice().sort((a,b)=>a.club.localeCompare(b.club)).map(p=>{
      const n=count(s.items,x=>x.player===p.id&&x.fixture===p.fixture)
      return [p.club,p.name,p.fixture,n,n===0?'uncovered':n<30?'early':'30+']
    }))}</details>`
  }).join('')}`
}

export function weeksDue(fixtures,now){
  return [...new Set(fixtures.filter(g=>g.started&&Number.isInteger(g.event)&&g.event>0&&g.event<=38&&
    Date.parse(g.kickoff_time)<=now&&now-Date.parse(g.kickoff_time)<3*day).map(g=>g.event))]
}

const json=file=>JSON.parse(readFileSync(file,'utf8'))
function save(path,body){
  writeFileSync(path+'.tmp',body,{mode:0o600})
  renameSync(path+'.tmp',path)
}

export async function monitor(dir,platforms,week,offline=false,verifyOnly=false){
  mkdirSync(dir,{recursive:true,mode:0o700})
  const root=realpathSync(new URL('../',import.meta.url))
  if((realpathSync(dir)+sep).startsWith(root+sep)) throw Error('Use storage outside the repository')
  const errors=[]
  const required=platforms.filter(k=>k!=='Watchalongs').flatMap(k=>k==='EPLThreads'?['Glory','Forest']:k==='Communities'?['Lemmy','ForumSCP','LePhoceen','ForosACB','ClubFeeds','ArabicTags','MilanWorld']:k==='Clubs'?['ClubFeeds','ArabicTags','MilanWorld']:k==='Forums'?['LePhoceen','ForosACB']:[k])
  const now=Date.now()
  if(!offline) try{
    const {boot,fixtures,season}=await calendar()
    const modelDir=existsSync(join(dir,'model'))?join(dir,'model'):null
    const extra=existsSync(join(dir,'aliases.json'))?json(join(dir,'aliases.json')):{}
    // One verification pass on a separate tick, within the existing no-agent job.
    // A pending live scan takes priority. Explicit verification never overwrites
    // the candidate set or triggers an implicit discovery scan.
    const scheduled=!week&&platforms.includes('Mastodon')
    const rounds=week?[week]:weeksDue(fixtures,now)
    let scanned=false
    for(const w of verifyOnly?[]:rounds){
      try{
        const file=join(dir,season+'-'+w+'.json')
        const state=existsSync(file)?json(file):empty(season,w)
        if(state.season!==season||state.week!==w) throw Error('Wrong checkpoint')
        if(!week&&state.discussionVersion===2&&state.expanded&&(!modelDir||state.model)&&state.timing&&state.timing.cutoff<=now&&state.checked>=state.timing.cutoff&&
           !state.pending.length&&platforms.length&&required.every(k=>state.sources[k]?.ok&&!state.sources[k].failed)) continue
        const games=fixtures.filter(g=>g.event===w)
        scanned=true
        const priorFile=join(dir,season+'-'+(w-1)+'.json')
        let previous
        try{if(existsSync(priorFile))previous=json(priorFile)}catch{errors.push('Prior activity unavailable MW'+(w-1))}
        await cycle(boot,games,state,platforms,undefined,now,extra,modelDir,!!week,null,previous)
        if(!currentAudit(state))delete state.audit
        state.expanded=true
        state.discussionVersion=2
        save(file,JSON.stringify(state))
        console.log(JSON.stringify(coverage(state)))
        if(state.sources.Brighton?.failed||state.sources.CommunityReplies?.failed||state.sources.YouTube?.failed||state.sources.SupporterReplies?.selected&&state.sources.SupporterReplies.failed||state.pending.length||required.some(k=>state.sources[k]?.selected!==false&&(!state.sources[k]?.ok||state.sources[k].failed))||
          (games.every(g=>g.finished)&&!state.timing)) errors.push('Partial coverage MW'+w)
      }catch{errors.push('Scan failed MW'+w+' · previous checkpoint retained')}
    }
    if(verifyOnly||scheduled&&!scanned){
      const weeks=verifyOnly?[week]:Array.from({length:38},(_,i)=>38-i)
      for(const w of weeks){
        const file=join(dir,season+'-'+w+'.json')
        if(!existsSync(file)){
          if(verifyOnly)errors.push('No private checkpoint for MW'+w)
          continue
        }
        try{
          const state=json(file)
          if(state.season!==season||state.week!==w||state.reviewOnly!==true)throw Error('Wrong checkpoint')
          if(!verifyOnly&&!due(state,now,modelDir))continue
          const prior=currentAudit(state)
          const audit=await verifyCheckpoint(state,boot,fixtures.filter(g=>g.event===w),{now,modelDir,extra})
          const current=json(file)
          if(fingerprint(current)!==audit.fingerprint)throw Error('Concurrent scan')
          current.audit={...audit,attempts:(prior?.attempts??0)+1}
          save(file,JSON.stringify(current))
          const {rows,fingerprint:privateKey,...summary}=audit
          console.log(JSON.stringify(summary))
          if(audit.failures||audit.replayFailures)errors.push('Partial source checks MW'+w)
        }catch{errors.push('Verification failed MW'+w+' · previous checkpoint retained')}
        break
      }
    }
  }catch{errors.push('Calendar or local configuration unavailable')}
  const states=[]
  for(const name of readdirSync(dir).filter(n=>/^\d{4}-\d{1,2}\.json$/.test(n))){
    const path=join(dir,name)
    const state=json(path)
    if(state.reviewOnly!==true||name!==state.season+'-'+state.week+'.json'||!Array.isArray(state.items)) continue
    if(now-state.checked>14*day&&!verifyOnly){unlinkSync(path);continue}
    states.push(state)
  }
  states.sort((a,b)=>b.checked-a.checked)
  if(process.env.FP_DISCOVERY_CACHE){
    const {replay}=await import('./free-replay.mjs')
    states.push(...replay(process.env.FP_DISCOVERY_CACHE).filter(row=>!states.some(s=>s.week===row.week&&s.season===row.season)))
  }
  const origins=[]
  for(const week of [18,17]){
    const summary=join(dir,'mw'+week+'-origin-summary.json')
    if(states.some(s=>s.week===week&&s.season===2026) && existsSync(summary)){
      try{
        const report=json(summary)
        if(report.week===week)origins.push(report)
      }catch{errors.push('MW'+week+' checks unavailable')}
    }
  }
  const checkpoints=states.filter(s=>s.season===2026&&[17,18].includes(s.week)&&Array.isArray(s.originals))
  for(let week=1;week<=15;week++){
    const path=join(dir,'backfill','2026-'+week+'.json')
    if(!existsSync(path))continue
    try{
      const s=json(path)
      if(s.reviewOnly!==true||s.week!==week||s.season!==2026||!Array.isArray(s.originals))
        throw Error('Checkpoint mismatch')
      checkpoints.push(s)
    }catch{errors.push('Archive checkpoint unavailable MW'+week)}
  }
  save(join(dir,'index.html'),dashboard(states,errors,Date.now(),false,origins,checkpoints))
  save(join(dir,'summary.html'),dashboard(states,errors,Date.now(),true,origins,checkpoints))
  for(const error of errors) console.error(error)
  return errors.length===0
}

if(import.meta.main){
  const args=process.argv.slice(2)
  const platforms=['Mastodon','Bluesky'].filter(k=>args.includes('--'+k.toLowerCase()))
  if(args.includes('--communities')||platforms.includes('Mastodon'))platforms.push('Communities')
  else if(args.includes('--clubs'))platforms.push('Clubs')
  else if(args.includes('--forums'))platforms.push('Forums')
  if(platforms.includes('Communities')||args.includes('--watchalongs'))platforms.push('Watchalongs')
  if(args.includes('--epl-feeds')||platforms.includes('Communities'))platforms.push('EPLFeeds','EPLThreads')
  const watch=args.includes('--watch')
  const week=args.find(s=>/^\d+$/.test(s))
  if(week&&(+week<1||+week>38||watch)) throw Error('Use 1–38 for one-off scans only')
  const dir=resolve(process.env.FP_PRIVATE_DIR||join(homedir(),'.fanpulse-review'))
  const verifyOnly=args.includes('--verify')
  if(verifyOnly&&(!week||watch||platforms.length||args.includes('--offline')))throw Error('Use --verify WEEK alone')
  do{
    // Run alongside the live worker under the existing launcher lock. Each
    // historical request commits independently, even if the live pass times out.
    const background=!args.includes('--offline') && !week && platforms.includes('Mastodon')
      ? Promise.allSettled([
          process.env.FP_REVIEWED_DIR
            ? import('./export-reviewed-week.mjs').then(m=>m.exportPending(dir,process.env.FP_REVIEWED_DIR))
            : null,
          import('./pipeline-alerts.mjs').then(m=>m.notify(dir)).catch(()=>console.error('Pipeline alert unavailable')),
          import('./backfill.mjs').then(m=>m.backfill(dir)),
          import('./public-reactions.mjs').then(m=>m.verifyBoth(dir)),
          import('./transfer-daily.mjs').then(m=>m.daily(dir)),
        ]) : null
    const ok=await monitor(dir,platforms,Number(week),args.includes('--offline'),verifyOnly)
    const partial=(await background)?.some(r=>r.status==='rejected')
    if(partial)console.error('Historical, origin or transfer tick failed. Private checkpoints retained.')
    if(!watch) process.exitCode=ok&&!partial?0:1
    else await pause(15*60000)
  }while(watch)
}
