import {
  VERIFIED_YOUNG_BREAKOUT_NAMES,
  getCardTier,
  type CardTier,
} from '@/lib/player-card-tiers'
import type { Trend } from '@/types'
import type { SentimentPlayer } from '@/types'
import type { TransferSagaSummary } from '@/components/TransferPulseCard'

/** The 40/25/20/15 Pulse formula weights (for the card-back breakdown visual). */
export const PULSE_FORMULA: {
  key: string
  label: string
  weight: number
  note: string
}[] = []

/** Unified card data shape consumed by <PlayerCard>. */
export interface PlayerCardData {
  /** Stable unique id (used for localStorage card-collection tracking). */
  id: string
  /** Real player name (verbatim from verified data). */
  name: string
  /** ISO nation code, e.g. "FRA". */
  nationCode: string
  /** Field position code, e.g. "LW". */
  position: string
  /** The hero number — real verified score (0-100). */
  pulseScore: number
  /** Label for the hero number (default "Pulse Score"). */
  scoreLabel: string
  /** Real verified trend. */
  trend: Trend
  /** Club name (when known from verified data). */
  clubName?: string
  /** Short club code (when known). */
  clubCode?: string
  /** True if the player won an official FIFA tournament award. */
  isAwardWinner: boolean
  /** Award name, when isAwardWinner is true. */
  awardName?: string
  /** True if the player is a verified young breakout (VERIFIED_YOUNG_BREAKOUT_NAMES). */
  isYoungBreakout: boolean
  /** Computed card tier (from getCardTier). */
  tier: CardTier
  /** Verified match fact / source citation (shown on card back). */
  verifiedNote: string
  /** Where the data came from (e.g. "Team of Tournament"). */
  source: string
  /** Verified fan-sentiment value (0-100) when available — shown on card back. */
  fanSentiment?: number
  /**
   * Wikipedia/CC-BY-SA photo URL for the player (always
   * https://upload.wikimedia.org/... when set). NULL/undefined → the card
   * renders a graceful initials-on-purple fallback avatar via
   * getFallbackAvatar(). NEVER a Google Images scrape or unlicensed source.
   * See src/lib/wikipedia-photo.ts.
   */
  photoUrl?: string | null
}

/** Historical static ranks lack an A1 evidence manifest. */
export function eliteXICards(): PlayerCardData[] {
  return []
}
export function crisisXICards(): PlayerCardData[] {
  return []
}
export function ballonDorCards(): PlayerCardData[] {
  return []
}

/** Build a PlayerCardData from a SentimentPlayer (live API data). */
export function fromSentimentPlayer(p: SentimentPlayer): PlayerCardData {
  const isYoungBreakout = VERIFIED_YOUNG_BREAKOUT_NAMES.has(p.name)
  return {
    id: `sentiment:${p.id}`,
    name: p.name,
    nationCode: p.nationCode,
    position: p.position ?? '—',
    pulseScore: p.pulseScore,
    scoreLabel: 'Pulse Score',
    trend: p.trend,
    isAwardWinner: false,
    isYoungBreakout,
    tier: getCardTier(p.pulseScore, p.trend, false, isYoungBreakout),
    verifiedNote: `Sentiment label: ${p.label.replace(/_/g, ' ')} · League: ${p.league}`,
    source: 'Match Sentiments',
    fanSentiment: p.sentiment,
    photoUrl: p.photoUrl ?? null,
  }
}

/**
 * Build a PlayerCardData from a TransferSagaSummary.
 *
 * Transfers do NOT carry a verified player Pulse Score — the saga has an
 * `avgSentiment` (0-100) reflecting fan mood about the rumor. We use that
 * real number as the hero, labelled "Fan Sentiment" (never "Pulse Score"),
 * and derive the tier from it. This is the anti-hallucination-safe choice:
 * we display the real saga sentiment, not a fabricated player score.
 */
export function fromTransferSaga(saga: TransferSagaSummary) {
  const score = saga.social.mean
  return {
    score,
    tier:
      score === null
        ? null
        : getCardTier(score, saga.social.trend ?? '', false, false),
  }
}

/**
 * The COMPLETE collection of collectible cards (for the Card Collection view
 * and the "X / total" counter). De-duplicated by id. This is the canonical
 * list a user can "collect" by browsing the tabs.
 *
 * Sourced entirely from verified static data (Elite XI + Crisis XI + Ballon
 * d'Or). Sentiment + transfer cards are dynamic (they come from the live API)
 * and are added to the collection as the user views them.
 */
export function collectibleCardCatalog(): PlayerCardData[] {
  const all = [...eliteXICards(), ...crisisXICards(), ...ballonDorCards()]
  const seen = new Set<string>()
  const out: PlayerCardData[] = []
  for (const c of all) {
    if (seen.has(c.id)) continue
    seen.add(c.id)
    out.push(c)
  }
  return out
}
