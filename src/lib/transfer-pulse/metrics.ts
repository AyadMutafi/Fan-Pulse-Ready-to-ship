import { caseFold } from './case-fold.ts'
export const VERSION = 'a2.1'
export const DAY = 86_400_000
export const STALE_MS = 30 * 60_000
export const labels = ['excited', 'skeptical', 'dreading', 'neutral'] as const
export type Label = (typeof labels)[number]
export interface Item {
  id: string
  url: string
  event: string
  text: string
  author: string
  reshare?: string
  quote?: boolean
  journalist?: boolean
  reason: string
  passage?: string
  label: Label | null
  score: number | null
}
export type Outcome = 'complete' | 'partial' | 'quota'
export interface Sweep {
  cutoff: string
  finished: string
  outcome: Outcome
  items: Item[]
}
export function percentages(counts: number[]) {
  if (counts.some((n) => !Number.isSafeInteger(n) || n < 0)) return null
  const total = counts.reduce((a, b) => a + b, 0)
  if (!total) return null
  const bins = counts.map((n) => Math.floor((100 * n) / total))
  const order = counts
    .map((n, i) => ({ i, rem: (100 * n) % total }))
    .sort((a, b) => b.rem - a.rem || a.i - b.i)
  for (const { i } of order.slice(0, 100 - bins.reduce((a, b) => a + b, 0)))
    bins[i]++
  return bins
}
const decisionKey = (p: Item) =>
  JSON.stringify([
    p.text,
    p.event,
    p.author,
    p.label,
    p.score,
    p.reason,
    p.passage,
    p.reshare,
    p.quote,
    p.journalist,
  ])
const byEvent = (a: Item, b: Item) =>
  Date.parse(a.event) - Date.parse(b.event) ||
  a.id.localeCompare(b.id) ||
  a.url.localeCompare(b.url) ||
  decisionKey(a).localeCompare(decisionKey(b))
export function reconcile(items: Item[], start: number, end: number) {
  const seen = new Set<string>(),
    copies = new Map<string, string>()
  const originals: Item[] = [],
    excluded: { id: string; reason: string }[] = []
  const counts = [0, 0, 0, 0]
  const decisions = new Map<string, string>()
  const conflicts = new Set<string>()
  for (const p of items) {
    const decision = decisionKey(p)
    if (decisions.has(p.id) && decisions.get(p.id) !== decision)
      conflicts.add(p.id)
    decisions.set(p.id, decision)
  }
  let sum = 0
  for (const raw of [...items].sort(byEvent)) {
    const p = conflicts.has(raw.id)
      ? { ...raw, label: null, score: null, reason: 'conflicting decisions' }
      : raw
    const t = Date.parse(p.event)
    if (
      !p.id ||
      !p.text.trim() ||
      !(t >= start && t < end) ||
      p.journalist ||
      seen.has(p.id)
    )
      continue
    seen.add(p.id)
    const key = caseFold(p.text.normalize('NFKC'))
      .replace(/https?:\/\/t\.co\/\S+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    const original = p.reshare || copies.get(key)
    if (original || (p.quote && !p.passage)) {
      excluded.push({
        id: p.id,
        reason: original
          ? 'copy of ' + original
          : 'quote without independent stance',
      })
      continue
    }
    copies.set(key, p.id)
    const index = labels.indexOf(p.label as Label)
    const valid =
      p.reason === 'accepted' &&
      !!p.passage &&
      p.text.includes(p.passage) &&
      index >= 0 &&
      p.score !== null &&
      Number.isFinite(p.score) &&
      p.score >= 0 &&
      p.score <= 100
    originals.push(valid ? p : { ...p, label: null, score: null })
    if (valid) {
      counts[index]++
      sum += p.score!
    } else excluded.push({ id: p.id, reason: p.reason })
  }
  const k = counts.reduce((a, b) => a + b, 0)
  return {
    c: seen.size,
    d: originals.length,
    k,
    counts,
    pct: percentages(counts),
    mean: k ? sum / k : null,
    caption:
      counts[0] === counts[2]
        ? null
        : counts[0] > counts[2]
          ? 'More excited than dreading'
          : 'More dreading than excited',
    originals,
    excluded,
  }
}
export function social(
  last: Sweep | null,
  attempt: Outcome | null,
  at: number,
) {
  const end = last ? Date.parse(last.cutoff) : NaN
  const start = end - 7 * DAY
  const measured =
    last?.outcome === 'complete' ? reconcile(last.items, start, end) : null
  const status =
    attempt === 'quota'
      ? 'Quota paused'
      : attempt === 'partial'
        ? 'Partial coverage'
        : !measured
          ? 'Collection unavailable'
          : at - Date.parse(last!.finished) > STALE_MS
            ? 'Stale'
            : 'Fresh'
  const date = Math.floor(end / DAY) * DAY
  const timeline = measured
    ? Array.from({ length: 7 }, (_, i) => {
        const day = date - (6 - i) * DAY
        const m = reconcile(measured.originals, day, Math.min(day + DAY, end))
        return {
          date: new Date(day).toISOString().slice(0, 10),
          d: m.d,
          k: m.k,
          pct: m.pct,
          counts: m.counts,
          mean: m.mean,
          partial: i === 6,
        }
      })
    : []
  const lastDay = measured?.originals.filter(
    (p) => Date.parse(p.event) >= end - DAY,
  ).length
  const prev = measured?.originals.filter(
    (p) =>
      Date.parse(p.event) >= end - 2 * DAY && Date.parse(p.event) < end - DAY,
  ).length
  const trend =
    lastDay == null || prev == null || !(lastDay || prev)
      ? null
      : lastDay >= 2 && lastDay > 1.3 * prev
        ? 'rising'
        : prev >= 2 && prev > 1.3 * lastDay
          ? 'falling'
          : 'stable'
  return {
    status,
    lastSuccess: last?.finished ?? null,
    start: measured ? new Date(start).toISOString() : null,
    end: last?.cutoff ?? null,
    c: measured?.c ?? null,
    d: measured?.d ?? null,
    k: measured?.k ?? null,
    counts: measured?.counts ?? null,
    pct: measured?.pct ?? null,
    mean: measured?.mean ?? null,
    caption: measured?.caption ?? null,
    trend,
    timeline,
    exclusions: measured?.excluded.length ?? null,
    posts: (measured?.originals ?? []).map(
      ({ id, url, event, label, score }) => ({ id, url, event, label, score }),
    ),
  }
}
export function ballot(rows: { vote: string }[] | null) {
  if (!rows || rows.some((r) => !['good', 'mixed', 'bad'].includes(r.vote)))
    return null
  const [good, mixed, bad] = ['good', 'mixed', 'bad'].map(
    (v) => rows.filter((r) => r.vote === v).length,
  )
  const total = rows.length
  const approval = total ? (good * 100) / total : null
  return {
    good,
    mixed,
    bad,
    total,
    pct: percentages([good, mixed, bad]),
    approval,
    band:
      approval === null
        ? null
        : approval >= 70
          ? 'Excellent'
          : approval >= 50
            ? 'Good'
            : approval >= 30
              ? 'Mixed'
              : 'Poor',
    score: total ? Math.round((100 * good + 50 * mixed) / total) / 10 : null,
  }
}
export interface Report {
  status?: 'active' | 'completed' | 'debunked'
  id: string
  url: string
  handle: string
  name: string
  outlet: string
  reportedAt: string
  excerpt: string
}
export interface Check {
  id: string
  checkedAt: string
  report: Report | null
}
export function reports(checks: Check[], at: number) {
  const latest = new Map<string, Check>()
  for (const c of [...checks].sort(
    (a, b) =>
      b.checkedAt.localeCompare(a.checkedAt) ||
      Number(!!a.report) - Number(!!b.report) ||
      JSON.stringify(a).localeCompare(JSON.stringify(b)),
  )) {
    if (Date.parse(c.checkedAt) <= at && !latest.has(c.id)) latest.set(c.id, c)
  }
  return [...latest.values()]
    .filter(
      (c) =>
        at - Date.parse(c.checkedAt) < DAY &&
        c.report &&
        Date.parse(c.report.reportedAt) <= at,
    )
    .map((c) => ({ ...c.report!, checkedAt: c.checkedAt }))
    .sort(
      (a, b) =>
        b.reportedAt.localeCompare(a.reportedAt) || a.id.localeCompare(b.id),
    )
}
export interface SagaIdentity {
  id: string
  playerName: string
  fromClubName: string
  toClubName: string
  playerNationCode: string
  fromClubCode: string
  toClubCode: string
  playerPhotoUrl: string | null
}
export interface Snapshot extends SagaIdentity {
  version: string
  snapshotId: string
  asOf: string
  social: ReturnType<typeof social>
  reports: ReturnType<typeof reports>
  voteCounts: ReturnType<typeof ballot>
  votesAsOf: string | null
  fanReadLikelihood: null
}
export function metricLines(s: Snapshot) {
  const m = s.social,
    v = s.voteCounts
  const lines = [
    m.d === null
      ? 'Fan post collection unavailable'
      : m.d === 0
        ? '0 posts · Awaiting fan reactions'
        : m.d + ' fan posts',
    ...(m.c !== null && m.c !== m.k
      ? [m.c + ' collected · ' + m.k + ' classified']
      : []),
    ...(m.d && !m.k ? ['Awaiting classified fan reactions'] : []),
  ]
  if (m.pct && m.counts)
    labels.forEach((l, i) =>
      lines.push(
        m.counts![i] + ' of ' + m.k + ' ' + l + ' (' + m.pct![i] + '%)',
      ),
    )
  if (m.caption) lines.push(m.caption)
  if (m.mean !== null)
    lines.push(
      'Fan sentiment ' + m.mean.toFixed(1) + '/100 · ' + m.k + ' classified',
    )
  lines.push(
    m.status +
      (m.lastSuccess
        ? ' · Last successful sweep ' + m.lastSuccess
        : ' · Last successful sweep unavailable'),
  )
  if (m.start)
    lines.push(
      'Post window ' + m.start + ' to ' + m.end + ' UTC (end exclusive)',
    )
  lines.push(
    s.reports.length +
      ' verified reports · ' +
      new Set(s.reports.map((r) => r.handle)).size +
      ' sources',
  )
  for (const r of s.reports)
    lines.push(
      r.name +
        ' · ' +
        r.reportedAt +
        ' · Verified ' +
        r.checkedAt +
        ' · ' +
        r.url,
    )
  lines.push(
    !v
      ? 'Votes unavailable'
      : !v.total
        ? '0 votes · Be the first to vote'
        : v.good +
          ' of ' +
          v.total +
          ' in-app voters approve (' +
          Math.round(v.approval!) +
          '%) · ' +
          v.score!.toFixed(1) +
          '/10 · ' +
          v.band,
  )
  if (v?.total)
    lines.push(
      ['good', 'mixed', 'bad']
        .map(
          (l, i) =>
            [v.good, v.mixed, v.bad][i] + ' ' + l + ' (' + v.pct![i] + '%)',
        )
        .join(' · '),
    )
  if (s.votesAsOf) lines.push('Votes as of ' + s.votesAsOf)
  return lines
}
export function shareLines(s: Snapshot) {
  return [
    s.playerName + ' → ' + s.toClubName,
    ...metricLines(s),
    'As of ' + s.asOf,
    'Snapshot ' + s.snapshotId,
  ]
}
