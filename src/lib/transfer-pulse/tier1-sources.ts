/**
 * Tier 1 Journalist Source List — Transfer Pulse (Top 10 X.com accounts)
 *
 * ANTI-HALLUCINATION GATE: A transfer rumor only enters Transfer Pulse if one
 * of the Top 10 verified Tier 1 X.com journalists below has reported it
 * directly from their own account. Better to miss a rumor than surface a
 * low-tier or fabricated one.
 *
 * Verification: Handles match the journalists' verified X profiles.
 * Reliability scores (0–1) reflect community consensus (r/soccer reliability
 * tiers) and editorial oversight (The Athletic / Sky / RMC / Relevo / ESPN).
 *
 * HANDLE FORMAT NOTE:
 *   Tier1Source.handle stores the handle WITH the leading '@' (e.g. '@FabrizioRomano')
 *   for display. The runtime matching layer (TIER1_HANDLES, isTier1Journalist,
 *   getTier1Source) strips '@' and lowercases so URL/DB handles match directly.
 */

export interface Tier1Source {
  /** Journalist display name, e.g. "Fabrizio Romano" */
  name: string
  /** Exact X handle WITH leading '@' */
  handle: string
  /** Outlet / publication, e.g. "The Athletic" */
  outlet: string
  /** Reliability 0-1, based on community/journalist consensus */
  reliability: number
  /** Which league/market/club the journalist is strongest in */
  specialty: string
}

export const TIER1_SOURCES: Tier1Source[] = [
  { name: 'Fabrizio Romano', handle: '@FabrizioRomano', outlet: 'Independent', reliability: 0.98, specialty: 'Pan-European' },
  { name: 'David Ornstein', handle: '@David_Ornstein', outlet: 'The Athletic', reliability: 0.97, specialty: 'Pan-European / Premier League' },
  { name: 'Gianluca Di Marzio', handle: '@DiMarzio', outlet: 'Sky Sport Italia', reliability: 0.95, specialty: 'Pan-European / Serie A' },
  { name: 'Florian Plettenberg', handle: '@Plettigoal', outlet: 'Sky Sport DE', reliability: 0.95, specialty: 'Bundesliga / Premier League' },
  { name: 'Matteo Moretto', handle: '@MatteMoretto', outlet: 'Relevo', reliability: 0.95, specialty: 'La Liga / Pan-European' },
  { name: 'Laurie Whitwell', handle: '@lauriewhitwell', outlet: 'The Athletic', reliability: 0.95, specialty: 'Manchester United' },
  { name: 'Adam Crafton', handle: '@AdamCrafton_', outlet: 'The Athletic', reliability: 0.94, specialty: 'Premier League' },
  { name: 'Fabrice Hawkins', handle: '@FabriceHawkins', outlet: 'RMC Sport', reliability: 0.93, specialty: 'Ligue 1 / PSG / Premier League' },
  { name: 'Rob Dawson', handle: '@RobDawsonESPN', outlet: 'ESPN', reliability: 0.93, specialty: 'Manchester clubs / Premier League' },
  { name: 'Sam Lee', handle: '@SamLee', outlet: 'The Athletic', reliability: 0.93, specialty: 'Manchester City' },
]

/**
 * O(1) lookup set of the Top 10 Tier 1 X.com handles, lowercased and WITHOUT
 * the leading '@'.
 */
export const TIER1_HANDLES: ReadonlySet<string> = new Set(
  TIER1_SOURCES.map((s) => s.handle.replace(/^@/, '').toLowerCase()),
)

/**
 * Normalize a handle for comparison: trim, strip a leading '@', lowercase.
 */
function normalizeHandle(handle: string): string {
  return handle.replace(/^@/, '').trim().toLowerCase()
}

/**
 * Returns true if a journalist's X handle is in the Top 10 Tier 1 list.
 * Case-insensitive; accepts the handle with or without a leading '@'.
 */
export function isTier1Journalist(handle: string): boolean {
  if (!handle) return false
  return TIER1_HANDLES.has(normalizeHandle(handle))
}

/**
 * Returns the Tier1Source for a given handle, or null.
 * Case-insensitive; accepts the handle with or without a leading '@'.
 */
export function getTier1Source(handle: string): Tier1Source | null {
  if (!handle) return null
  const normalized = normalizeHandle(handle)
  return (
    TIER1_SOURCES.find(
      (s) => s.handle.replace(/^@/, '').toLowerCase() === normalized,
    ) ?? null
  )
}

// ── Backward-compatibility aliases ───────────────────────────────────────────
/** @deprecated Use getTier1Source. */
export const lookupTier1 = getTier1Source

/** @deprecated Use isTier1Journalist. */
export const isTier1Handle = isTier1Journalist
