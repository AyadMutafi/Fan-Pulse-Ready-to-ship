/** R1-d prerequisites only. No DB, network, scoring, persistence or publication.
 * Callers must supply verified identities, target classifications and provenance.
 * A clear result is NOT permission to award points: A2, coverage, calibration,
 * review and durable-storage gates remain external and mandatory.
 */
import { holtForecast, detectDeltaAnomalies } from './forecast'

export type RaceSignal = 'PERFORMANCE_OPINION' | 'AWARD_CAMPAIGN' | 'OFF_TOPIC' | 'NOISE'
export interface RacePost {
  source: string
  postId: string
  authorPlatform: string // Identity namespace; independent of embedding storage source.
  authorId: string | null // Verified platform-native ID, not a display name.
  playerId: string
  weekStart: string // UTC Monday of the verified fixture kickoff, not post time.
  fixtureId: string
  postedAt: string
  signal: RaceSignal | null
}
/** Structural projection of PostEmbedding; no generated Prisma client needed. */
export interface RaceEmbedding {
  source: string
  postId: string
  model: string
  vector: string // PostEmbedding JSON storage format.
}
export interface IntegrityOptions {
  embeddingModel: string
  embeddingDimensions: number
  cosineThreshold?: number
  authorWeeklyCap?: number
}
export interface Exclusion {
  post: RacePost
  reason: 'INVALID_IDENTITY' | 'UNCLASSIFIED' | 'NON_PERFORMANCE' | 'EXACT_DUPLICATE'
    | 'CONFLICTING_IDENTITY' | 'EMBEDDING_UNAVAILABLE' | 'NEAR_DUPLICATE' | 'AUTHOR_CAP'
  representative?: { source: string; postId: string }
  similarity?: number
}
export interface PostIntegrityResult {
  status: 'AWAITING_EVIDENCE' | 'REVIEW_REQUIRED' | 'FILTERED'
  retained: RacePost[]
  excluded: Exclusion[]
  reviewRequired: boolean
  incomplete: boolean
}
const HOUR = 3_600_000
const key = (...parts: string[]) => JSON.stringify(parts)
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0
const present = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0

function normalized(vector: readonly number[]): number[] | null {
  if (!vector.length || vector.some(v => !Number.isFinite(v))) return null
  // Scale first to avoid overflow/underflow for finite, extreme components.
  let scale = 0
  for (const value of vector) scale = Math.max(scale, Math.abs(value))
  if (scale === 0) return null
  const scaled = vector.map(v => v / scale)
  const length = Math.sqrt(scaled.reduce((sum, v) => sum + v * v, 0))
  return scaled.map(v => v / length)
}
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number | null {
  if (a.length !== b.length) return null
  const x = normalized(a), y = normalized(b)
  if (!x || !y) return null
  return Math.max(-1, Math.min(1, x.reduce((sum, v, i) => sum + v * y[i], 0)))
}
function parseVector(value: string, dimensions: number): number[] | null {
  try {
    const vector: unknown = JSON.parse(value)
    if (!Array.isArray(vector) || vector.length !== dimensions ||
      vector.some(v => typeof v !== 'number' || !Number.isFinite(v))) return null
    return normalized(vector)
  } catch { return null }
}
function validPost(post: RacePost): boolean {
  const week = Date.parse(post.weekStart)
  return [post.source, post.postId, post.authorPlatform, post.authorId, post.playerId, post.fixtureId].every(present) &&
    Number.isFinite(Date.parse(post.postedAt)) && Number.isFinite(week) &&
    new Date(week).toISOString() === post.weekStart && new Date(week).getUTCDay() === 1 &&
    week % (24 * HOUR) === 0
}

/** Deterministic whole-batch filter. Feed the complete player-week, not independent
 * pages: otherwise duplicates and author caps cannot be enforced across pages.
 * Cosine matches are candidate copies, held for human review, never proof of bots.
 * Compare to representatives (including capped representatives), never chain
 * transitively through suppressed candidates. Never mutate caller-owned arrays.
 */
export function filterRacePosts(
  posts: readonly RacePost[], embeddings: readonly RaceEmbedding[], options: IntegrityOptions,
): PostIntegrityResult {
  const threshold = options.cosineThreshold ?? 0.95
  const cap = options.authorWeeklyCap ?? 3
  if (!present(options.embeddingModel) || !Number.isSafeInteger(options.embeddingDimensions) ||
    options.embeddingDimensions < 1 || !Number.isFinite(threshold) || threshold <= 0 || threshold > 1 ||
    !Number.isSafeInteger(cap) || cap < 1) throw new RangeError('Invalid integrity options')
  const retained: RacePost[] = [], excluded: Exclusion[] = []
  let incomplete = false, reviewRequired = false
  const vectors = new Map<string, number[] | null>()
  for (const embedding of embeddings) {
    const id = key(embedding.source, embedding.postId)
    // Schema guarantees uniqueness; duplicate projections are ambiguous, fail closed.
    if (vectors.has(id)) { vectors.set(id, null); continue }
    vectors.set(id, embedding.model === options.embeddingModel
      ? parseVector(embedding.vector, options.embeddingDimensions) : null)
  }
  const identities = new Map<string, string>()
  const conflicts = new Set<string>()
  for (const post of posts) {
    const id = key(post.source, post.postId, post.playerId)
    const fingerprint = key(post.authorPlatform, post.authorId ?? '', post.weekStart, post.fixtureId, post.postedAt, post.signal ?? '')
    if (identities.has(id) && identities.get(id) !== fingerprint) conflicts.add(id)
    identities.set(id, fingerprint)
  }
  const seen = new Set<string>()
  const representatives = new Map<string, { post: RacePost; vector: number[] }[]>()
  const authorCounts = new Map<string, number>()
  const ordered = [...posts].sort((a, b) => {
    const at = Date.parse(a.postedAt), bt = Date.parse(b.postedAt)
    return (Number.isFinite(at) ? at : 0) - (Number.isFinite(bt) ? bt : 0) ||
      compare(key(a.source, a.postId, a.playerId), key(b.source, b.postId, b.playerId))
  })
  for (const post of ordered) {
    const id = key(post.source, post.postId, post.playerId)
    if (!validPost(post)) {
      excluded.push({ post, reason: 'INVALID_IDENTITY' }); incomplete = true; continue
    }
    if (conflicts.has(id)) {
      excluded.push({ post, reason: 'CONFLICTING_IDENTITY' }); incomplete = true; continue
    }
    if (seen.has(id)) { excluded.push({ post, reason: 'EXACT_DUPLICATE' }); continue }
    seen.add(id)
    if (post.signal == null || !['PERFORMANCE_OPINION', 'AWARD_CAMPAIGN', 'OFF_TOPIC', 'NOISE'].includes(post.signal)) {
      excluded.push({ post, reason: 'UNCLASSIFIED' }); incomplete = true; continue
    }
    if (post.signal !== 'PERFORMANCE_OPINION') {
      excluded.push({ post, reason: 'NON_PERFORMANCE' }); continue
    }
    const vector = vectors.get(key(post.source, post.postId))
    if (!vector) { excluded.push({ post, reason: 'EMBEDDING_UNAVAILABLE' }); incomplete = true; continue }
    const scope = key(post.playerId, post.weekStart)
    const candidates = representatives.get(scope) ?? []
    const match = candidates.map(candidate => ({
      candidate, similarity: cosineSimilarity(vector, candidate.vector)!,
    })).find(candidate => candidate.similarity >= threshold)
    if (match) {
      excluded.push({ post, reason: 'NEAR_DUPLICATE', similarity: match.similarity,
        representative: { source: match.candidate.post.source, postId: match.candidate.post.postId } })
      reviewRequired = true
      continue
    }
    candidates.push({ post, vector }); representatives.set(scope, candidates)
    const author = key(post.authorPlatform, post.authorId!, post.playerId, post.weekStart)
    const count = authorCounts.get(author) ?? 0
    if (count >= cap) { excluded.push({ post, reason: 'AUTHOR_CAP' }); continue }
    authorCounts.set(author, count + 1)
    retained.push(post)
  }
  return { status: reviewRequired ? 'REVIEW_REQUIRED' : incomplete || !retained.length ? 'AWAITING_EVIDENCE' : 'FILTERED',
    retained, excluded, reviewRequired, incomplete }
}

/** PulseSnapshot projection PLUS mandatory external provenance. Raw schema rows
 * alone cannot establish velocity: postCount may be cumulative or overlapping.
 * takenAt is capture time; windowStart/windowEnd define the observed event bucket.
 * Input counts must already represent independent posts with identical filtering.
 */
export interface VelocitySnapshot {
  scope: string
  takenAt: string
  postCount: number | null
  windowStart: string
  windowEnd: string
  coverageComplete: boolean
  sourceRosterVersion: string
  countDefinition: 'independent-performance-posts-per-hour-v1'
}
export interface VelocityOptions {
  minBaselinePoints?: number
  zThreshold?: number
  minExcessPosts?: number
}
export interface VelocityAssessment {
  status: 'BASELINE_UNAVAILABLE' | 'REVIEW_REQUIRED' | 'NO_SPIKE'
  reason: string
  expected: number | null
  observed: number | null
  excess: number | null
  deltaZ: number | null
}
/** Prior-only Holt volume forecast. The shared detector flags negative deltas;
 * negating COUNTS makes an upward velocity shock a negative delta. Sentiment is
 * deliberately never used here. Any flag requests review, with no points output.
 */
export function assessRaceVelocity(
  history: readonly VelocitySnapshot[], current: VelocitySnapshot | null, options: VelocityOptions = {},
): VelocityAssessment {
  const min = options.minBaselinePoints ?? 12
  const z = options.zThreshold ?? 2
  const amplitude = options.minExcessPosts ?? 10
  if (!Number.isSafeInteger(min) || min < 3 || !Number.isFinite(z) || z <= 0 ||
    !Number.isFinite(amplitude) || amplitude <= 0) throw new RangeError('Invalid velocity options')
  const unavailable = (reason: string): VelocityAssessment => ({
    status: 'BASELINE_UNAVAILABLE', reason, expected: null, observed: null, excess: null, deltaZ: null,
  })
  if (!current || history.length < min) return unavailable('Insufficient observed history')
  const rows = [...history].sort((a, b) => Date.parse(a.windowStart) - Date.parse(b.windowStart))
  rows.push(current)
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i], start = Date.parse(row.windowStart), end = Date.parse(row.windowEnd)
    if (!row.coverageComplete || !Number.isSafeInteger(row.postCount) || row.postCount! < 0 ||
      !present(row.scope) || row.scope !== current.scope ||
      !present(row.sourceRosterVersion) || row.sourceRosterVersion !== current.sourceRosterVersion ||
      row.countDefinition !== 'independent-performance-posts-per-hour-v1' ||
      !Number.isFinite(start) || !Number.isFinite(end) || start % HOUR !== 0 || end - start !== HOUR ||
      !Number.isFinite(Date.parse(row.takenAt)) || Date.parse(row.takenAt) < end ||
      (i > 0 && Date.parse(rows[i - 1].windowEnd) !== start)) {
      return unavailable('Missing, overlapping, incomplete or incomparable observation windows')
    }
  }
  const values = rows.slice(0, -1).map(row => row.postCount!)
  const fit = holtForecast(values, 1)!
  // Do not turn a degenerate baseline into a confident absence of manipulation.
  if (!Number.isFinite(fit.band) || fit.band < 1e-9) return unavailable('Degenerate residual baseline')
  const expected = Math.max(0, fit.forecast[0]), observed = current.postCount!
  const excess = observed - expected
  const anomalies = detectDeltaAnomalies([...values, observed].map(value => -value), z)
  const latest = anomalies.find(anomaly => anomaly.index === values.length)
  const residualLimit = Math.max(amplitude, z * fit.band / 1.2816)
  // Either a surprising level or a delta shock, both with an absolute amplitude gate.
  const spike = excess >= amplitude && (excess >= residualLimit || latest !== undefined)
  return { status: spike ? 'REVIEW_REQUIRED' : 'NO_SPIKE',
    reason: spike ? 'Unexpected independent-post velocity; human review required' : 'No spike under the proposed thresholds',
    expected, observed, excess, deltaZ: latest ? -latest.z : null }
}
