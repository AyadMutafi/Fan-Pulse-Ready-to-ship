export type EvidenceStats = {
  candidates: number|null
  originals: number|null
  anchors: number|null
  verifiedPlayers: number|null
  lastSuccessfulScan: string|null
}
export type Receipt = {
  finishedAt?: string
  lastSuccessfulScan?: string
  lastAttempt?: string
  candidates?: number
  scannedLinks?: number
  originals?: number
  anchors?: number
  archived?: boolean
}
export type WeekState = 'ranked' | 'partial' | 'current' | 'review' | 'archive' | 'unknown'
type Calendar = { lastWeek:number; available:number[]; coverage:Record<number,number> }
type Game = {event:number|null; finished:boolean; started:boolean}

export function defaultWeek(requested:number, current:number, ranked:number[]) {
  return requested || ranked[0] || current
}

export function pipelineStatus(history:Calendar, games:Game[], receipts:Record<number,Receipt>, now:number) {
  const weeks = Array.from({length:history.lastWeek}, (_,i) => {
    const week = history.lastWeek-i
    const r = receipts[week] ?? {}
    const fixtures = games.filter(g=>g.event===week)
    const finishedAt = r.finishedAt && Date.parse(r.finishedAt)<=now ? r.finishedAt : null
    const finished = !!finishedAt || (fixtures.length>0 && fixtures.every(g=>g.finished))
    const active = !finished && fixtures.some(g=>g.started)
    const ranked = history.available.includes(week)
    const state:WeekState = ranked ? 'ranked' : history.coverage[week] ? 'partial'
      : active ? 'current' : r.candidates ? 'review' : r.archived ? 'archive' : 'unknown'
    const alert = ranked || !finished ? null : !finishedAt ? 'missing-finish-time'
      : now-Date.parse(finishedAt)>48*3600000 ? 'unranked-over-48h' : null
    return {week,state,active,finishedAt,alert,
      candidates:r.scannedLinks??r.candidates??null,originals:r.originals??null,anchors:r.anchors??null,
      verifiedPlayers:history.coverage[week]??((r.scannedLinks??r.candidates)!=null && !ranked ? 0 : null),
      lastSuccessfulScan:r.lastSuccessfulScan??null,
      lastAttempt:r.lastAttempt??null}
  })
  return { rankedWeekCount:history.available.length, weeks,
    alerts:weeks.flatMap(({week,alert})=>alert?[{week,reason:alert}]:[]) }
}

export const labels = {
  ranked:'Ranked', partial:'Partial', current:'In progress', review:'Awaiting evidence review',
  archive:'Not collected', unknown:'Status unavailable',
}
export const explanations = {
  ranked:'Verified reactions are available for this week.',
  partial:'Some players have verified reactions, but there is no complete board.',
  current:'In progress — rankings after full time, subject to evidence review.',
  review:'Candidate links were collected, but too few reactions have passed review.',
  archive:'No eligible fan reactions were collected for this archived week.',
  unknown:'Collection status has not been confirmed for this week.',
}
type Row = {week:number;state:WeekState}
export function orderedWeeks(rows:Row[]) {
  const order = ['ranked','partial','current','review','unknown','archive']
  return [...rows].sort((a,b)=>order.indexOf(a.state)-order.indexOf(b.state)||b.week-a.week)
}
export function weekState(history:{weeks?:Row[]}|undefined, week:number):WeekState {
  return history?.weeks?.find(row=>row.week===week)?.state ?? 'unknown'
}

export function topFiveGap(history:{available:number[];coverage:Record<number,number>;weeks?:{week:number;finishedAt:string|null}[]}|undefined, week:number) {
  if(!history?.weeks?.some(row=>row.week===week && row.finishedAt) || history.available.includes(week))return null
  const n=history.coverage[week]??0
  return n<5 ? 'MW '+week+' · Full time. '+n+'/5 players have verified fan evidence. '+(5-n)+' more needed for the Top 5.' : null
}
