import {calendar,read,timing} from './free-round.mjs'
import {auditRound} from './free-evidence.mjs'
import {redditEnabled,socialWeek} from '../src/lib/social-week.ts'
import {liveUrl,performance} from '../src/lib/round-feeds.ts'
import {publishedFanWeeks} from '../src/lib/published-fan-weeks.ts'
import {publication} from '../src/lib/publication.ts'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
const week=Number(process.argv[2])
const {boot,fixtures,season}=await calendar()
const state=JSON.parse(readFileSync(join(process.env.FP_PRIVATE_DIR,season+'-'+week+'.json')))
if(state.week!==week||season!==2026||state.season!==season)throw Error('Checkpoint mismatch')
const games=fixtures.filter(f=>f.event===week)
const now=Date.now()
const window=await timing(games,boot.teams,read,now)
const rows=(await read(liveUrl(week))).elements
// Only use explicitly approved credentials. Never allocate paid reads.
const env=process.env.FANPULSE_AUTO_MW18==='1'&&week===18&&redditEnabled(process.env)
  ? {...process.env,FANPULSE_X_MONTHLY_POSTS:'0',X_BEARER_TOKEN:undefined} : {}
const audit=await auditRound(state,boot,games,rows,window,env,read,now)
const codes=new Map(boot.teams.map(t=>[t.id,{code:t.short_name}]))
const approved=redditEnabled(env)&&games.every(g=>g.finished)
  ? await socialWeek(week,games,boot.teams,boot.elements,codes,rows,Math.min(now,window?.cutoff??now),env,async()=>false)
  : null
const edition=approved??publishedFanWeeks.find(w=>w.matchweek===week)??null
const {reason,finished,due,publish}=publication(week,games,{week,finishes:window?.finishes??{},ratings:edition?performance(edition,games,boot.elements,codes,rows):[]},edition,now)
console.log(JSON.stringify({asOf:new Date(now),week,finished,fixtures:games.length,checkedAt:new Date(state.checked),
  cutoff:due&&new Date(due),audit,reason,publish,writes:0},null,2))
