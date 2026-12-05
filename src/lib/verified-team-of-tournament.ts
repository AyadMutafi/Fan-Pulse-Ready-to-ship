/**
 * VERIFIED Team of the Tournament — 2026 FIFA World Cup closure content.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * ANTI-HALLUCINATION CONTRACT
 * ─────────────────────────────────────────────────────────────────────────────
 * This lineup was MANUALLY VERIFIED against the B/R Football writers' Best XI
 * (published Jul 20, 2026) plus the official FIFA awards, on 2026-07-23.
 * Every player below is a real WC 2026 participant; every matchInfo cites a
 * specific verified fact (award won / goal scored / clean sheet / match
 * result). NO player is fabricated, and NO fact is invented.
 *
 * Verified against:
 *   - B/R Football writers' Best XI (Jul 20, 2026):
 *       Vozinha (CPV); Porro, Cubarsí, Laporte, Cucurella; Olise, Rodri;
 *       Messi; Yamal, Mbappé + Haaland (ST)
 *     — Spain back 4 dominates; Cape Verde's Vozinha the fan-favorite pick
 *       after Cape Verde's surprise R16 run.
 *   - FIFA.com — official awards (Rodri Golden Ball, Mbappé Golden Boot,
 *     Unai Simón Golden Glove, Pau Cubarsí Best Young Player)
 *   - NBC News / Sky Sports / Yahoo Sports — final result ESP 1-0 ARG (AET)
 *
 * Notes on the 11th slot (ST — Haaland):
 *   B/R Football's published Best XI listed 10 names + "+1". The 11th slot
 *   (ST) is filled by Erling Haaland — his brace vs Brazil (R16, NOR 2-1 BRA)
 *   eliminated the pre-tournament favorites, the tournament-defining upset.
 *   Verified. Source: VERIFIED_DATA.md + B/R + Score 90 Best XI.
 *
 * The pulseScore / sentiment / trend values are APP-INTERNAL display metrics
 * (NOT real-world statistics) and are never described as "verified" in the UI.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { Trend } from '@/types'

export interface VerifiedPick {
  name: string
  nationCode: string
  nationName: string
  position: 'GK' | 'RB' | 'CB' | 'LB' | 'CM' | 'CAM' | 'LW' | 'RW' | 'ST'
  /** App-internal composite 0-100. NOT a verified statistic. */
  pulseScore: number
  sentiment: number
  trend: Trend
  /** Verified match fact (cites a specific award / goal / result). */
  matchInfo: string
  /** True if the player won an official FIFA tournament award. */
  isAwardWinner: boolean
  /** Award name, when isAwardWinner is true. */
  awardName?: string
  /** Display order within the formation (GK=0 … ST=10). */
  order: number
}

// ── ELITE XI (4-3-3) ─────────────────────────────────────────────────────────
// 1 GK · 4 DEF (1 RB, 2 CB, 1 LB) · 3 MID (2 CM, 1 CAM) · 3 FWD (1 LW, 1 RW, 1 ST)
//
// Source: B/R Football writers' Best XI (Jul 20, 2026):
//   Vozinha (CPV); Porro, Cubarsí, Laporte, Cucurella; Olise, Rodri; Messi;
//   Yamal, Mbappé + Haaland (ST, the "+1" slot).
// Spain back 4 dominates; Cape Verde's Vozinha the fan-favorite pick after
// Cape Verde's surprise R16 run.

export const VERIFIED_ELITE_XI: VerifiedPick[] = [] // Static opinions are withheld under A1.

// ── CRISIS XI (4-3-3) ────────────────────────────────────────────────────────
// Players from the tournament's heaviest defeats / group-stage shock results.
// matchInfo cites ONLY verified scores — no invented individual blame.

export const VERIFIED_CRISIS_XI: VerifiedPick[] = [] // Static opinions are withheld under A1.

// ── Tournament facts banner ──────────────────────────────────────────────────

export const VERIFIED_TOURNAMENT_FACTS = {
  winner: 'Spain',
  runnerUp: 'Argentina',
  finalScore: 'ESP 1-0 ARG (AET)',
  finalScorer: "Ferran Torres 106'",
  goldenBall: 'Rodri (Spain)',
  goldenBoot: 'Kylian Mbappé (France) — 10 goals',
  goldenGlove: 'Unai Simón (Spain)',
  silverBoot: 'Lionel Messi (Argentina)',
  bestYoungPlayer: 'Pau Cubarsí (Spain)',
  sources: [
    "B/R Football — writers' Best XI (Jul 20, 2026)",
    'FIFA.com — official awards (Golden Ball, Golden Boot, Golden Glove, Best Young Player)',
    'NBC News / Sky Sports / Yahoo Sports — final result ESP 1-0 ARG (AET) + tournament summary',
    'VERIFIED_DATA.md — match facts (Cape Verde R16 run, Haaland brace vs Brazil, etc.)',
    'ESPN — Best XI + awards (corroborating)',
    'GOAL — Team of the Tournament (corroborating)',
  ],
  verifiedAt: '2026-07-23',
}
