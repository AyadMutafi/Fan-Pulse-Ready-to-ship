// Discovery only. Never import into rankings or treat a search hit as a vote.
import { classify } from './local-sentiment.mjs'
import { participants, redditEnabled, redditSession, reddit } from '../src/lib/social-week.ts'
import { live } from '../src/lib/round-feeds.ts'
import { postIdentity } from '../src/lib/fan-xi.ts'
import { readFileSync } from 'node:fs'

// Index complete roster identities, never a shared first name or club.
// The fixture matcher still considers both benches and requires minutes.
const fullNameVariants = {
  'william saliba':['ويليام ساليبا','ساليبا'],
  'declan rice':['ديكلان رايس'],
  'martin odegaard':['مارتن أوديغارد','أوديغارد','أوديجارد'],
  'kai havertz':['كاي هافرتز','هافرتز'],
  'bruno guimaraes rodriguez moura':['Bruno Guimarães','برونو غيمارايش'],
  'cole palmer':['كول بالمر'],
  'moises caicedo corozo':['Moisés Caicedo','مويسيس كايسيدو','كايسيدو'],
  'joao pedro junqueira de jesus':['جواو بيدرو'],
  'dominic calvert lewin':['دومينيك كالفرت لوين','كالفرت لوين'],
  'alisson becker':['أليسون بيكر'],
  'jeremie frimpong':['جيريمي فريمبونغ','فريمبونغ'],
  'joe gomez':['جو غوميز','جو جوميز'],
  'florian wirtz':['فلوريان فيرتز'],
  'dominik szoboszlai':['دومينيك سوبوسلاي','سوبوسلاي'],
  'alexander isak':['ألكسندر إيزاك','إيزاك'],
  'rayan cherki':['ريان شرقي'],
  'erling haaland':['إيرلينغ هالاند','إيرلينج هالاند'],
  'bruno borges fernandes':['Bruno Fernandes','برونو فرنانديز','برونو فيرنانديز'],
  'bryan mbeumo':['برايان مبومو','مبيومو'],
  'marcus rashford':['ماركوس راشفورد','راشفورد'],
  'amad diallo':['أماد ديالو'],
  'omar marmoush':['عمر مرموش','مرموش']
}
const variants = {
  saka: ['ساكا','サカ','萨卡','사카','сака'],
  haaland: ['هالاند','هالند','ハーランド','哈兰德','홀란','холанд'],
  salah: ['محمد صلاح','صلاح','サラー','萨拉赫','살라','салах'],
  palmer: ['بالمر','パーマー','帕尔默','파머'],
  wirtz: ['فيرتز','ヴィルツ','维尔茨','비르츠'],
}
export function normalize(value) {
  return value.normalize('NFKD').toLowerCase().replace(/[\u0640\u064b-\u065f\u0300-\u036f]/gu,'')
    .replace(/ø/g,'o').replace(/ł/g,'l').replace(/œ/g,'oe').replace(/ß/g,'ss').replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()
}
const compact = /[\p{Script=Han}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Hiragana}]/u
function contains(text, alias) {
  return compact.test(alias) ? text.includes(alias) : (' '+text+' ').includes(' '+alias+' ')
}
function source(url) {
  if (typeof url !== 'string') return
  const b = /^https:\/\/bsky\.app\/profile\/(did:plc:[a-z2-7]{24})\/post\/([a-z0-9]+)$/.exec(url)
  if (b) return 'bsky:'+b[1]+':'+b[2]
  if (url.includes('reddit.com') && !/\/comment\/[a-z0-9]+\/$/.test(url)) return
  return postIdentity(url)?.id
}

// Refresh for every FPL entry, including substitutes and players yet to appear.
export function dictionary(elements, extra={}) {
  return Object.fromEntries(elements.map(p=>{
    const id='fpl-'+p.id
    const full=(p.first_name+' '+p.second_name).trim()
    const named=Object.hasOwn(fullNameVariants,normalize(full))?fullNameVariants[normalize(full)]:[]
    const names=[full,p.web_name,p.second_name,...named].filter(Boolean)
    const base=names.flatMap(n=>[normalize(n),normalize(n).replaceAll(' ','')])
    const surname=normalize(p.second_name).split(' ').at(-1)
    if (surname?.length>=4) base.push(surname)
    const aliases=[...base,...base.flatMap(n=>Object.hasOwn(variants,n)?variants[n]:[]),...(extra[id]??[])]
    return [id,[...new Set(aliases.map(normalize).filter(Boolean))]]
  }))
}

export function coverage(roster, posts, start, end, tag, extra = {}) {
  const rows = roster.map(p => {
    const base = [...p.aliases,p.name].map(normalize)
    const names = [...base,...base.flatMap(a => Object.hasOwn(variants,a)?variants[a]:[]),...(extra[p.playerId] ?? [])]
    return { id:p.playerId, player:p.name, club:p.clubCode,
      names:[...new Set(names.map(normalize).filter(a=>a.length >= (compact.test(a)?2:3)))],
      mentions:[], contextual:[] }
  })
  const owners = new Map()
  for (const row of rows) for (const name of row.names)
    owners.set(name,(owners.get(name)??0)+1)
  for (const row of rows) row.names=row.names.filter(n=>owners.get(n)===1)
  const shared=[...owners].filter(([,count])=>count>1).map(([name])=>name)
  const seen = new Set(), texts = new Set(), authors = new Set(), parents = new Map()
  const valid = posts.filter(p => source(p.url) && typeof p.text==='string' &&
    typeof p.author==='string' && p.author.trim() && Number.isSafeInteger(p.time) &&
    p.time>=start && p.time<end).sort((a,b)=>a.time-b.time)
  for (const p of valid) {
    const id=source(p.url), text=normalize(p.text)
    if (!text || seen.has(id)) continue
    seen.add(id)
    const hits=rows.filter(r=>r.names.some(n=>contains(text,n)))
    if (hits.length>1 || (!hits.length && shared.some(n=>contains(text,n)))) continue
    if (hits.length===1) parents.set(id,hits[0])
    const parent=source(p.parent)
    const row=hits[0] ?? (parent && parent.split(':')[0]===id.split(':')[0] && parents.get(parent))
    if (!row || p.anchor || texts.has(text)) continue
    const author=JSON.stringify([row.id,id.split(':')[0],p.author])
    if (authors.has(author)) continue
    authors.add(author)
    texts.add(text)
    const lead={url:p.url,utc:new Date(p.time).toISOString(),languages:p.languages??[]}
    if (hits.length) row.mentions.push({...lead,sentiment:classify(p.text,p.languages)})
    else row.contextual.push({...lead,parent:p.parent})
  }
  return rows.map(r=>{
    const count=r.mentions.length
    const terms='('+r.names.map(n=>'"'+n+'"').join(' OR ')+')'
    return {...r, action:count>=30?'standard':count>=10?'expand':count>=3?'threads':'priority',
      xSearch:'https://x.com/search?f=live&q='+encodeURIComponent(terms+' '+tag),
      widerSearch:'https://x.com/search?f=live&q='+encodeURIComponent(terms+' ('+r.club+' OR #PL OR #EPL)'),
      redditSearch:'https://www.reddit.com/search/?type=comments&q='+encodeURIComponent(r.player+' '+r.club)}
  }).sort((a,b)=>a.mentions.length-b.mentions.length)
}

async function json(url) {
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000)})
  if (!res.ok) throw Error('Source unavailable: '+res.status)
  return res.json()
}
async function bluesky(tag) {
  const data=await json('https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?'+
    new URLSearchParams({q:tag,sort:'latest',limit:'100'}))
  const link=uri=>uri?.replace(/^at:\/\/(did:plc:[a-z2-7]{24})\/app\.bsky\.feed\.post\//,'https://bsky.app/profile/$1/post/')
  return data.posts.filter(p=>p.record?.text?.match(/#[a-z0-9_]+/gi)?.some(t=>t.toUpperCase()===tag)
    && p.uri?.startsWith('at://'+p.author.did+'/app.bsky.feed.post/')).map(p=>({
      author:p.author.did,url:link(p.uri),text:p.record.text,time:Date.parse(p.record.createdAt),
      languages:p.record.langs,parent:link(p.record.reply?.parent?.uri),
    }))
}

export async function report(week, imports=[], read=json, stats=live, search=bluesky, extra={}, env={}, session=redditSession, readThreads=reddit) {
  if (!Number.isInteger(week)||week<1||week>38) throw Error('Specify matchweek 1–38')
  const root='https://fantasy.premierleague.com/api/'
  const [boot,games,rows]=await Promise.all([read(root+'bootstrap-static/'),read(root+'fixtures/?event='+week),stats(week)])
  const codes=new Map(boot.teams.map(t=>[t.id,{code:t.short_name}]))
  const aliases=dictionary(boot.elements,extra)
  const fixtures=[]
  let headers
  const approved=redditEnabled(env) && env.REDDIT_NO_COST==='1'
  let unavailable=false
  for (const game of games) {
    const start=Date.parse(game.kickoff_time)
    if (game.event!==week || !game.started || !Number.isFinite(start)) continue
    const tag='#'+codes.get(game.team_h).code+codes.get(game.team_a).code
    const roster=participants(game,boot.elements,codes,rows)
    const now=Date.now()
    let posts=[],status='skipped'
    if (roster.length && now>=start && now-start<48*3600000) {
      try { posts=await search(tag); status='sampled' } catch { status='unavailable' }
    }
    let redditStatus=approved?'skipped':'disabled'
    if (approved && roster.length && now>=start && now-start<48*3600000) {
      redditStatus='unavailable'
      if (!unavailable) try {
        headers??=await session(env)
        const clubs=[game.team_h,game.team_a].map(id=>boot.teams.find(t=>t.id===id)?.name)
        if (clubs.every(Boolean)) {
          const comments=await readThreads(headers,clubs,start,now)
          posts=[...posts,...comments]
          redditStatus='sampled'
        }
      } catch { unavailable=true }
    }
    const local=imports.filter(p=>p.fixture===game.id)
    fixtures.push({fixture:game.id,tag,bluesky:status,reddit:redditStatus,imported:local.length,
      players:coverage(roster,[...local,...posts],start,Math.min(now,start+48*3600000),tag,aliases)})
  }
  return {week,reviewOnly:true,dictionary:aliases,fixtures}
}
export async function currentWeek(read=json) {
  const boot=await read('https://fantasy.premierleague.com/api/bootstrap-static/')
  const current=boot.events.filter(e=>e.is_current)
  if (current.length!==1) throw Error('No unique current week')
  return current[0].id
}
if (import.meta.main) {
  const watch=process.argv[2]==='--watch'
  do {
    try {
      const input=process.argv[3]?JSON.parse(readFileSync(process.argv[3],'utf8')):{}
      const week=watch||process.argv[2]==='auto'?await currentWeek():Number(process.argv[2])
      const result=await report(week,input.posts??[],json,live,bluesky,input.aliases??{},process.env)
      console.log(JSON.stringify({checkedAt:new Date().toISOString(),...result}))
    } catch (err) {
      if (!watch) throw err
      console.error('Coverage cycle unavailable. Retrying in 15 minutes.')
    }
    if (watch) await new Promise(resolve=>setTimeout(resolve,900000))
  } while (watch)
}
