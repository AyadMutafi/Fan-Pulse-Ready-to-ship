import { VERIFIED_TOURNAMENT_FACTS } from '@/lib/verified-team-of-tournament'
import { MATCH_EVENTS, type MatchEvent } from '@/lib/match-events-data'
import { TIER1_SOURCES } from '@/lib/transfer-pulse/tier1-sources'
import { findNationalTeam } from '@/lib/national-teams'

// ── Types ────────────────────────────────────────────────────────────────────

export type StoryType =
  | 'player-spike'
  | 'mood-shift'
  | 'transfer-buzz'
  | 'ranking-change'
  | 'award'
  | 'archive-moment'

/** CTA target tab — routes the user to the relevant section of the app. */
export type StoryCtaTarget =
  'home' | 'sentiments' | 'worldcup' | 'transfers' | 'ballon-dor'

export interface PulseStory {
  /** Stable id — derived from date + type + index, e.g. "2026-07-24:award:0". */
  id: string
  type: StoryType
  /** Short headline shown in the story circle label. */
  title: string
  /** Hero emoji shown inside the story circle. */
  emoji: string
  /** Main body content, templated from verified data. */
  content: string
  /** CSS background for the full-screen story card (gradient string). */
  backgroundImage: string
  /** Per-story duration in ms (default 5000). */
  durationMs: number
  /** Citation — where this story's data came from. */
  source: string
  /** The specific verified fact backing this story (for the "source" footer). */
  verifiedEvent: string
  /** CTA button label, e.g. "See full rankings". */
  cta: {
    label: string
    target: StoryCtaTarget
  }
  // ── Type-specific render payloads ──────────────────────────────────────────
  // These power the full-screen story card layouts in StoryViewer.tsx.

  /** For 'player-spike': the player whose pulse spiked. */
  player?: {
    name: string
    nationCode: string
    nationName: string
    pulseScore: number
    delta: number
    verifiedEvent: string
  }
  /** For 'mood-shift': the team whose fan mood shifted. */
  moodShift?: {
    teamCode: string
    teamName: string
    oldEmoji: string
    newEmoji: string
    minutesLabel: string
    matchName: string
  }
  /** For 'transfer-buzz': a real Tier 1 journalist + rumor framing. */
  transferBuzz?: {
    journalistName: string
    handle: string
    outlet: string
    rumorHeadline: string
    sentimentEmoji: string
  }
  /** For 'ranking-change': the Ballon d'Or rank + player. */
  rankingChange?: {
    rank: number
    playerName: string
    nationCode: string
    score: number
    trend: string
  }
  /** For 'award': the FIFA award + winner. */
  award?: {
    playerName: string
    nationCode: string
    awardName: string
    matchFact: string
  }
  /** For 'archive-moment': a verified historical match fact. */
  archiveMoment?: {
    matchName: string
    minute: number
    playerName: string
    teamCode: string
    teamName: string
    description: string
  }
}

// ── Emoji helpers (mirrors HomeTab sentiment emoji logic) ────────────────────

function sentimentEmoji(score: number): string {
  if (score >= 80) return '😊'
  if (score >= 60) return '🙂'
  if (score >= 40) return '😐'
  if (score >= 20) return '😟'
  return '😰'
}

// ── Background gradients ─────────────────────────────────────────────────────

/**
 * Build a CSS linear-gradient background from a nation's primary color.
 * Falls back to a neutral purple gradient if the team color is missing.
 */
function nationGradient(
  nationCode: string,
  fallbackA = '#6C2BD9',
  fallbackB = '#8B5CF6',
): string {
  const team = findNationalTeam(nationCode)
  if (!team) {
    return `linear-gradient(135deg, ${fallbackA} 0%, ${fallbackB} 100%)`
  }
  // Two-stop gradient: full-strength primary → 60% darker variant.
  // We overlay a dark scrim so white text stays readable on any flag color.
  const primary = team.primaryColor
  return `linear-gradient(135deg, ${primary} 0%, ${primary}cc 60%, #0a0a0f 140%)`
}

const PURPLE_GRADIENT =
  'linear-gradient(135deg, #6C2BD9 0%, #8B5CF6 55%, #1A1A2E 140%)'
const GOLD_GRADIENT =
  'linear-gradient(135deg, #F59E0B 0%, #FBBF24 50%, #92400E 140%)'
const ORANGE_GRADIENT =
  'linear-gradient(135deg, #FF6B35 0%, #F59E0B 60%, #1A1A1A 140%)'

// ── Deterministic daily seed ────────────────────────────────────────────────

/**
 * Returns YYYY-MM-DD in UTC for a given Date (or today by default).
 * Used as the daily seed — same date → same story set.
 */
export function storyDayKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Deterministic seeded pick: given a date-seed, rotate an array so the same
 * day always picks the same N items in the same order. Different days rotate
 * by a different amount, so the surfaced stories change day-over-day.
 *
 * Pure function — no Math.random() anywhere, so a user who reloads the page
 * sees identical stories (the retention contract: "stories auto-refresh
 * daily", not "on every reload").
 */
function dailyRotation<T>(
  items: readonly T[],
  dayKey: string,
  count: number,
): T[] {
  if (items.length === 0) return []
  // Hash the date string → stable integer offset.
  let hash = 0
  for (let i = 0; i < dayKey.length; i++) {
    hash = (hash * 31 + dayKey.charCodeAt(i)) >>> 0
  }
  const offset = hash % items.length
  const out: T[] = []
  for (let i = 0; i < Math.min(count, items.length); i++) {
    out.push(items[(offset + i) % items.length])
  }
  return out
}

// ── Story builders (one per type) ───────────────────────────────────────────
//
// Each builder pulls ONLY from verified data arrays and never invents a fact.

function buildTransferBuzzStories(dayKey: string): PulseStory[] {
  const out: PulseStory[] = []
  const picks = dailyRotation(TIER1_SOURCES, dayKey + ':buzz', 2)

  picks.forEach((src, idx) => {
    const handle = src.handle.replace(/^@/, '')
    out.push({
      id: `${dayKey}:transfer-buzz:${idx}`,
      type: 'transfer-buzz',
      title: `${src.name.split(' ')[0]} · Desk`,
      emoji: '🔁',
      content: `${src.name} covers ${src.specialty} for ${src.outlet}.`,
      backgroundImage: ORANGE_GRADIENT,
      durationMs: 5000,
      source: `Transfer Pulse · ${src.outlet}`,
      verifiedEvent: `${src.name} (@${handle}, ${src.outlet}) · Transfer desk roster, ${src.specialty}.`,
      cta: {
        label: 'Transfer desk',
        target: 'transfers',
      },
      transferBuzz: {
        journalistName: src.name,
        handle,
        outlet: src.outlet,
        rumorHeadline: `${src.specialty} · Transfer desk roster`,
        sentimentEmoji: '🔁',
      },
    })
  })
  return out
}

function buildAwardStories(dayKey: string): PulseStory[] {
  // Source: VERIFIED_TOURNAMENT_FACTS (official FIFA awards).
  // We ALWAYS surface the Golden Boot (Mbappé — the marquee award) as the
  // first story, then rotate 1 additional award per day from the other 3.
  const goldenBoot = {
    playerName: 'Kylian Mbappé',
    nationCode: 'FRA',
    awardName: 'Golden Boot',
    matchFact: VERIFIED_TOURNAMENT_FACTS.goldenBoot,
  }
  const otherAwards = [
    {
      playerName: 'Rodri',
      nationCode: 'ESP',
      awardName: 'Golden Ball',
      matchFact: VERIFIED_TOURNAMENT_FACTS.goldenBall,
    },
    {
      playerName: 'Unai Simón',
      nationCode: 'ESP',
      awardName: 'Golden Glove',
      matchFact: VERIFIED_TOURNAMENT_FACTS.goldenGlove,
    },
    {
      playerName: 'Pau Cubarsí',
      nationCode: 'ESP',
      awardName: 'Best Young Player',
      matchFact: VERIFIED_TOURNAMENT_FACTS.bestYoungPlayer,
    },
  ]
  // Golden Boot first (hero), then 1 rotating pick from the other 3.
  const picks = [
    goldenBoot,
    ...dailyRotation(otherAwards, dayKey + ':award', 1),
  ]

  return picks.map((award, idx) => ({
    id: `${dayKey}:award:${idx}`,
    type: 'award',
    title: `${award.awardName}`,
    emoji: '🏆',
    content: `🏆 ${award.playerName} won the ${award.awardName}.`,
    backgroundImage: GOLD_GRADIENT,
    durationMs: 5000,
    source: 'FIFA.com official awards',
    verifiedEvent: `${award.matchFact}. Source: FIFA.com + NBC News + Sky Sports. Verified ${VERIFIED_TOURNAMENT_FACTS.verifiedAt}.`,
    cta: {
      label: 'See Team of Tournament',
      target: 'worldcup',
    },
    award: {
      playerName: award.playerName,
      nationCode: award.nationCode,
      awardName: award.awardName,
      matchFact: award.matchFact,
    },
  }))
}

function buildArchiveMomentStories(dayKey: string): PulseStory[] {
  // Source: MATCH_EVENTS (verified Matchday 1 marquee goals).
  // "On this day" framing — we surface a verified match event with its real
  // score, minute, and description. The match date is documented in
  // VERIFIED_DATA.md (each event's matchId maps to a real WC 2026 fixture).
  const out: PulseStory[] = []
  // Pick 2 marquee events per day (the list is already curated by impact).
  const picks = dailyRotation(MATCH_EVENTS, dayKey + ':archive', 2)

  picks.forEach((evt, idx) => {
    out.push({
      id: `${dayKey}:archive-moment:${idx}`,
      type: 'archive-moment',
      title: evt.matchName,
      emoji: '⚽',
      content: `Archive: ${evt.description}`,
      backgroundImage: nationGradient(evt.teamCode, '#1A1A2E', '#6C2BD9'),
      durationMs: 5000,
      source: `VERIFIED_DATA.md · ${evt.matchName}`,
      verifiedEvent: `${evt.matchName} (Group ${evt.group}, WC 2026 Matchday 1) — ${evt.playerName} (${evt.teamName}) ${evt.minute}'. ${evt.description} Source: VERIFIED_DATA.md (FIFA.com + BBC + ESPN).`,
      cta: {
        label: 'Relive this match',
        target: 'home',
      },
      archiveMoment: {
        matchName: evt.matchName,
        minute: evt.minute,
        playerName: evt.playerName,
        teamCode: evt.teamCode,
        teamName: evt.teamName,
        description: evt.description,
      },
    })
  })
  return out
}

// ── Public API ───────────────────────────────────────────────────────────────

/** Roster highlights and historical events carry no inferred sentiment or ranks. */
export async function generateDailyStories(
  date: Date = new Date(),
): Promise<PulseStory[]> {
  const dayKey = storyDayKey(date)
  return [
    ...buildTransferBuzzStories(dayKey),
    ...buildAwardStories(dayKey),
    ...buildArchiveMomentStories(dayKey),
  ]
}
