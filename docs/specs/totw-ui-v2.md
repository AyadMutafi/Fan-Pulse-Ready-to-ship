# TOTW UI v2 — Spec

Target component: `src/components/TeamOfTheWeekTab.tsx`
Backend surface: `src/app/api/epl/totw/route.ts`, `src/app/api/epl/last-sync/route.ts`
Stakeholders: CEO (wants visible app results), CTO (review), Astra (implementation)

## Goal

Make Team of the Week the weekly viral moment of Fan Pulse. Today the tab is
functional but emotionally flat and ergonomically broken (defaults to
Matchweek 1, buries the pitch, players are inert, no share). v2 fixes all six
issues below.

---

## Acceptance criteria

### 1. Default to the latest matchweek with data
- **Current**: `const [matchweek, setMatchweek] = useState(1)` — every fresh
  visit starts at MW1 and the user must tap "Next" 20+ times.
- **Required**:
  - On mount, fetch the latest matchweek that actually has TOTW data and
    initialize `matchweek` to it.
  - Add backend support: extend `GET /api/epl/totw` to accept `?latest=1`
    (returns the highest matchweek with `hasMatchData === true`, plus the
    TOTW payload for that week), OR add a new `GET /api/epl/totw/latest`
    route that returns `{ matchweek: number, hasMatchData: boolean }`.
    Implementer's choice — prefer extending the existing route to avoid a
    second round trip.
  - If the requested matchweek has `hasMatchData === false`, auto-decrement
    `matchweek` (down to 1) until a week with data is found, so the tab
    never opens on an empty state by default.
  - The `< Prev` / `Next >` selector still lets users browse history
    manually; the auto-decrement only runs on initial load.

### 2. Fix World-Cup-era terminology
- **Current**: the list header reads "Tournament-Defining Moments" /
  "Worst Performances" — a WC leftover that reads wrong for EPL.
- **Required**:
  - TOTW list header → "Best XI — Matchweek {n}"
  - Flops list header → "Worst XI — Matchweek {n}"
  - Subtitle stays "ranked by fan sentiment".
  - No other "tournament" strings in this component.

### 3. Pitch-first layout
- **Current**: the bulleted text list renders above the 4-3-3 pitch; the
  pitch (the emotional centerpiece) is buried.
- **Required**:
  - The 4-3-3 pitch formation card renders **first** (hero), full-width.
  - The ranked list renders **below** it as supporting detail, titled per #2.
  - Pitch card gets a subtle elevation/glow on the active side (green for
    TOTW, red for Flops) to match the Elite/Crisis treatment in the (now
    archived) WC tab.
  - No other reorder; keep the matchweek selector and TOTW/Flops toggle
    above the pitch.

### 4. Tappable players with Pulse breakdown modal
- **Current**: TOTW players are static — no interaction. The (archived) WC
  tab already shipped a 4-component Pulse breakdown modal
  (`/api/pulse-score?playerId=...`).
- **Required**:
  - Each player avatar on the pitch is a button; clicking opens a modal
    reusing the existing `/api/pulse-score` endpoint and the 4-component
    layout (Match Performance / Fan Sentiment / AI Narrative / Momentum).
  - If the endpoint returns no data for an EPL player (it was built for WC
    players), show an honest empty state inside the modal — do NOT fabricate
    scores. Log the gap; a follow-up ticket will extend `pulse-score` to EPL
    players (out of scope for v2).
  - Keyboard accessible: Enter/Space opens the modal; Esc closes.

### 5. Shareable TOTW card
- **Current**: no share. Home's transfer cards already have a shareable-card
  pattern (`src/components/ShareableTransferCard.tsx`,
  `src/components/common/FanCardButton.tsx`).
- **Required**:
  - Add a "Share Team of the Week" button in the TOTW header.
  - Generates a static shareable card (PNG via the existing
    `html-to-image` / canvas pattern used by ShareableTransferCard, or an
    OG-image-style route) containing: matchweek, formation, the 11 player
    names + club crests + mood emojis, and the Fan Pulse watermark.
  - Must respect the A1 evidence contract: no fabricated metrics on the
    share image. Only show `pulseScore`, `sentiment` mood emoji, club, and
    name — all of which come from `/api/epl/totw`.
  - Web Share API where available; fallback to download/copy.

### 6. Mobile pitch sizing
- **Current**: player avatars are 40px (`size-10`) on mobile — too small to
  read faces/initials.
- **Required**:
  - Mobile avatar ≥ 48px (`size-12`), name max-width ≥ 72px.
  - Reduce horizontal gap so 4-across backline still fits 320px viewport
    without horizontal scroll.
  - Tap target ≥ 44px (WCAG) for each player (acceptance criterion #4
    depends on this).

---

## Non-goals (v2)
- Extending `/api/pulse-score` to EPL players (separate ticket).
- Re-skinning the matchweek selector or TOTW/Flops toggle.
- Changing the `/api/epl/totw` response shape beyond the `?latest=1`
  addition.
- Touching the FPL tab (FPL↔TOTW consolidation is a separate decision).

## Definition of done
- All six criteria implemented on branch `feat/totw-ui-v2` (off `main`
  after PR-A merges).
- `bun run lint` clean.
- Local `bun run dev` loads the TOTW tab on the latest matchweek with data,
  pitch renders first, a player tap opens the breakdown modal, the Share
  button produces a card image.
- PR opened against `main` with screenshots (mobile + desktop) in the
  description.
