/**
 * Feed Sentiment Service — admin-seeded fan sentiment pipeline.
 *
 * Implements Layers 1+2+3 of the sentiment strategy:
 *   - Layer 1: SDK scraping via z-ai-web-dev-sdk (web_search + page_reader)
 *   - Layer 2: Reddit-focused search (free, high-quality tactical discussion)
 *   - Layer 3: Admin-curated hashtags + seed URLs (anchor the conversation)
 *
 * The cron job (or admin manual trigger) calls refreshMonitor() every 5 min
 * for each active FeedMonitor. The function:
 *   1. Builds a search query from the monitor's hashtags + match label
 *   2. Calls web_search to find new posts (Twitter, Reddit, news)
 *   3. Calls page_reader on each result URL to extract post content
 *   4. Skips URLs already in FeedPost table (de-duplication)
 *   5. Calls LLM to score each post's sentiment (0-100) + extract:
 *        - mentioned player IDs (matched against the monitor's tracked players)
 *        - a notable quote (for UI display)
 *   6. Saves new FeedPost records
 *   7. Recomputes PlayerSentiment aggregates for each tracked player
 *
 * The Pulse Engine then reads PlayerSentiment to compute the 25% Fan Sentiment
 * component of the Pulse Score (replaces the old "95% baseline" placeholder).
 */

import ZAI from 'z-ai-web-dev-sdk'
import type { PrismaClient } from '@prisma/client'

// ── Types ────────────────────────────────────────────────────────────────────

interface FeedMonitorData {
  id: string
  matchLabel: string
  teamCodes: string[]
  playerIds: string[]
  hashtags: string[]
  seedUrls: string[]
}

interface TrackedPlayer {
  id: string
  playerName: string
  nationCode: string
  position: string
}

interface ScrapedPost {
  url: string
  platform: 'twitter' | 'reddit' | 'web'
  author: string
  content: string
  postedAt: Date
}

interface LLMAnalysisResult {
  sentiment: number // 0-100
  positiveRatio: number // 0-1
  mentionedPlayerIds: string[] // player IDs found in content
  topQuote: string | null // notable fan quote extracted by LLM
  language: string // detected language code
}

export interface RefreshResult {
  monitorId: string
  newPosts: number
  skippedDuplicates: number
  failedPosts: number
  playersUpdated: number
  errors: string[]
  durationMs: number
}

// ── Constants ────────────────────────────────────────────────────────────────

const MAX_POSTS_PER_REFRESH = 20 // cap to control LLM cost
const MAX_CONTENT_LENGTH = 2000 // truncate long pages before LLM scoring
const LLM_BATCH_SIZE = 5 // posts per LLM call

// Rate limiting: the z-ai SDK enforces ~10 requests/min on free tier.
// We add a delay between SDK calls to avoid 429 errors.
// At 2s delay between page_reader calls, 20 posts = 40s — acceptable.
const SDK_CALL_DELAY_MS = 2000

/** Sleep helper for rate limiting. */
const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms))

// ── Public API ───────────────────────────────────────────────────────────────

/**
 * Refresh a single FeedMonitor: search → scrape → score → aggregate.
 * Called by the cron job (every 5 min) or admin manual trigger.
 */
export async function refreshMonitor(
  database: PrismaClient,
  monitorId: string,
): Promise<RefreshResult> {
  return {
    monitorId,
    newPosts: 0,
    skippedDuplicates: 0,
    failedPosts: 0,
    playersUpdated: 0,
    errors: [
      'Awaiting verified originals and target-specific A1 classifications',
    ],
    durationMs: 0,
  }
}

export async function endExpiredMonitors(
  database: PrismaClient,
): Promise<number> {
  const result = await database.feedMonitor.updateMany({
    where: {
      status: 'active',
      endsAt: { lt: new Date() },
    },
    data: { status: 'ended' },
  })
  return result.count
}

// ── Internal helpers ─────────────────────────────────────────────────────────

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function stripHtml(html: string): string {
  // Crude HTML stripper — good enough for content extraction.
  // The LLM only needs the text, not the markup.
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

// ── Anti-block helpers ───────────────────────────────────────────────────────

/** Extract the hostname from a URL (without www. prefix). */
function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

/** Classify a URL into a platform for display in the UI. */
function detectPlatform(url: string): 'twitter' | 'reddit' | 'web' {
  if (url.includes('reddit.com')) return 'reddit'
  if (url.includes('x.com') || url.includes('twitter.com')) return 'twitter'
  return 'web'
}

/**
 * Domains known to allow page_reader scraping (news sites, sports media).
 * Social media (Reddit, Instagram, X, TikTok) are deliberately EXCLUDED —
 * they return anti-bot block pages to page_reader. For those, we rely on
 * the search snippet (always available) + Reddit's public .json API.
 */
const SCRAPE_FRIENDLY_DOMAINS: readonly string[] = [
  'yahoo.com',
  'espn.com',
  'bbc.com',
  'bbc.co.uk',
  'theguardian.com',
  'goal.com',
  'skysports.com',
  'reuters.com',
  'apnews.com',
  'cbssports.com',
  'sportingnews.com',
  'fourfourtwo.com',
  'marca.com',
  'as.com',
  'mundodeportivo.com',
  'sportsmole.com',
  '90min.com',
  'football365.com',
  'talksport.com',
  'fifa.com',
  'mlssoccer.com',
  'worldsoccer.com',
  'espn.co.uk',
  'sportskeeda.com',
  'essentiallysports.com',
]

/** Returns true if the domain is in the scrape-friendly allowlist. */
function isScrapeFriendlyDomain(domain: string): boolean {
  if (!domain) return false
  return SCRAPE_FRIENDLY_DOMAINS.some(
    (d) => domain === d || domain.endsWith('.' + d),
  )
}

/**
 * Known anti-bot block-message patterns. If page_reader returns content
 * matching any of these, we discard it and fall back to the search snippet.
 * This catches Reddit's "blocked by network security", Instagram's
 * "Log into Instagram", Cloudflare's "Attention Required", etc.
 */
const BLOCK_MESSAGE_PATTERNS: readonly string[] = [
  'blocked by network security',
  'log into instagram',
  'please enable javascript',
  'access denied',
  'attention required',
  'enable javascript and cookies to continue',
  'are you a robot',
  'unusual traffic',
  'sorry, you have been blocked',
  'checking your browser',
  'cf-browser-verification',
  'cloudflare',
  'please verify you are a human',
  'captcha-bypass',
  'request blocked',
  'whoops, looks like this page',
  'this page is not available',
  'sorry, this content',
]

/** Returns true if the content looks like an anti-bot block page. */
function isBlockMessage(content: string): boolean {
  if (!content) return true
  const lower = content.toLowerCase()
  return BLOCK_MESSAGE_PATTERNS.some((p) => lower.includes(p))
}

/**
 * Extract post title + body + top comment from a Reddit .json API response.
 * Reddit's public JSON API (append .json to any reddit URL) returns the
 * post + comments as JSON — no auth, not blocked by anti-bot measures.
 * We parse out the most useful text for sentiment scoring.
 */
function extractRedditContent(rawJson: string): string {
  try {
    // page_reader may return the JSON wrapped in HTML or as raw text.
    // Try to extract the JSON payload either way.
    let jsonStr = rawJson
    // If it's HTML-wrapped, extract text content
    if (jsonStr.includes('<')) {
      jsonStr = stripHtml(jsonStr)
    }
    const parsed = JSON.parse(jsonStr)

    // Reddit JSON structure: [{ data: { children: [{ data: { title, selftext, ... } }] } }, { data: { children: [comments] } }]
    const postListing = Array.isArray(parsed) ? parsed[0] : parsed
    const postData = postListing?.data?.children?.[0]?.data
    if (!postData) return ''

    const title = String(postData.title || '').trim()
    const body = String(postData.selftext || '').trim()
    const author = String(postData.author || '').trim()
    const subreddit = String(
      postData.subreddit_name_prefixed || postData.subreddit || '',
    ).trim()

    // Try to get top comment (second listing in the array)
    let topComment = ''
    if (Array.isArray(parsed) && parsed[1]?.data?.children) {
      const comments = parsed[1].data.children
      for (const c of comments) {
        const text = String(c?.data?.body || '').trim()
        if (text && text.length > 20 && !text.includes('[deleted]')) {
          topComment = text
          break
        }
      }
    }

    const parts = [
      subreddit ? `[${subreddit}]` : '',
      title,
      body,
      topComment ? `Top comment: ${topComment}` : '',
    ].filter(Boolean)

    return parts.join(' — ').slice(0, MAX_CONTENT_LENGTH)
  } catch {
    // Not valid JSON — return empty so caller falls back to snippet
    return ''
  }
}

/**
 * Build search queries from the monitor's hashtags + match label.
 * We run multiple targeted queries to maximize coverage:
 *   1. Hashtag-focused query (catches X/Twitter posts)
 *   2. Reddit-focused query (catches r/soccer tactical threads)
 *   3. Match-label query (catches news articles quoting fans)
 */
function buildSearchQueries(monitor: FeedMonitorData): string[] {
  const queries: string[] = []

  // Query 1: Hashtags combined with match label (last 24h implied by freshness)
  if (monitor.hashtags.length > 0) {
    const hashtagPart = monitor.hashtags.slice(0, 3).join(' OR ')
    queries.push(`${hashtagPart} ${monitor.matchLabel}`.trim())
  }

  // Query 2: Reddit-focused (free, high-quality tactical discussion)
  if (monitor.teamCodes.length > 0) {
    const teams = monitor.teamCodes.join(' OR ')
    queries.push(`"${monitor.matchLabel}" (${teams}) site:reddit.com`)
  }

  // Query 3: General match label + "World Cup 2026"
  queries.push(`"${monitor.matchLabel}" "World Cup 2026" fan reaction`)

  return queries.slice(0, 3) // cap at 3 queries per refresh for cost control
}

const LLM_SENTIMENT_SYSTEM_PROMPT = `You are a football fan sentiment analyzer. For each post, output a JSON object with these fields:
{
  "s": <number 0-100>,           // sentiment score: 0=furious, 50=neutral, 100=euphoric
  "p": <number 0-1>,              // positive ratio: fraction of post that is positive
  "q": <string|null>,             // notable quote: a short, punchy, quotable fan reaction (max 140 chars) or null
  "l": <string>                   // detected language code: "en", "es", "ar", "fr", etc.
}

Scoring guidance:
- 90-100: Euphoric (won dramatically, hat-trick heroics, last-minute winner)
- 70-89: Happy (won comfortably, good performance)
- 50-69: Neutral (draw, mixed feelings)
- 30-49: Worried (lost narrowly, underperformed)
- 0-29: Furious (humiliated, defensive collapse, historic defeat)

Rules:
- Score based on the post's tone about the team/player, not the post's existence
- "q" should be a memorable quote IF one exists in the post, otherwise null
- Output ONE JSON object per post, separated by newlines
- Do not output anything else`

/**
 * LLM-score a batch of posts. Returns analyses aligned with the input array.
 * Also extracts mentioned player IDs by matching post content against the
 * tracked-player name index.
 */
async function scorePostBatchWithLLM(
  batch: ScrapedPost[],
  playerNameIndex: Map<string, string>,
  zai: any,
): Promise<(LLMAnalysisResult | null)[]> {
  const results: (LLMAnalysisResult | null)[] = new Array(batch.length).fill(
    null,
  )

  // Build user payload: array of {i, t} where t is truncated to 600 chars
  const userPayload = batch.map((p, idx) => ({
    i: idx,
    t: (p.content || '').slice(0, 600),
  }))

  let raw = ''
  try {
    const completion = await zai.chat.completions.create({
      messages: [
        { role: 'assistant', content: LLM_SENTIMENT_SYSTEM_PROMPT },
        { role: 'user', content: JSON.stringify(userPayload) },
      ],
      thinking: { type: 'disabled' },
    })
    raw = completion?.choices?.[0]?.message?.content || ''
  } catch (err) {
    console.warn('[feed-sentiment] LLM call failed:', String(err))
    return results
  }

  if (!raw.trim()) return results

  // The LLM may return either a JSON array OR newline-separated JSON objects.
  // Handle both formats gracefully. Also handle the case where the LLM omits
  // the "i" field (we fall back to the response position as the index).
  let parsed: any[] = []
  try {
    // Try array first
    const cleaned = raw
      .replace(/^\s*```(?:json)?\s*/i, '')
      .replace(/\s*```\s*$/i, '')
      .trim()
    const arrayParsed = JSON.parse(cleaned)
    if (Array.isArray(arrayParsed)) {
      parsed = arrayParsed
    } else {
      // Single object, not an array — wrap it
      parsed = [arrayParsed]
    }
  } catch {
    // Fall back to newline-delimited JSON objects
    const lines = raw.split('\n').filter((l) => l.trim().startsWith('{'))
    for (const line of lines) {
      try {
        const obj = JSON.parse(line.trim())
        parsed.push(obj)
      } catch {
        // skip malformed line
      }
    }
  }

  console.log(
    `[feed-sentiment] LLM returned ${parsed.length} parsed objects for batch of ${batch.length}`,
  )
  if (parsed.length > 0) {
    console.log(
      `[feed-sentiment] Sample LLM output: ${JSON.stringify(parsed[0]).substring(0, 200)}`,
    )
  }

  for (let responseIdx = 0; responseIdx < parsed.length; responseIdx++) {
    const item = parsed[responseIdx]
    if (!item || typeof item !== 'object') continue

    // Use the "i" field if present, otherwise fall back to the response position
    let idx: number
    if (typeof item.i === 'number') {
      idx = item.i
    } else if (typeof item.i === 'string' && item.i.trim()) {
      idx = parseInt(item.i, 10)
    } else {
      // LLM omitted "i" — assume responses are in the same order as inputs
      idx = responseIdx
    }
    if (!Number.isInteger(idx) || idx < 0 || idx >= batch.length) continue

    const score =
      typeof item.s === 'number' ? item.s : parseFloat(String(item.s))
    if (!Number.isFinite(score)) continue

    const positiveRatio = typeof item.p === 'number' ? item.p : NaN

    if (
      !Number.isFinite(positiveRatio) ||
      positiveRatio < 0 ||
      positiveRatio > 1 ||
      score < 0 ||
      score > 100
    )
      continue
    const language = typeof item.l === 'string' ? item.l : 'en'
    const topQuote =
      typeof item.q === 'string' && item.q.trim() ? item.q.trim() : null

    // Match mentioned players by scanning content for tracked player names
    const content = batch[idx].content.toLowerCase()
    const mentionedPlayerIds: string[] = []
    for (const [nameLower, playerId] of playerNameIndex) {
      if (content.includes(nameLower)) {
        mentionedPlayerIds.push(playerId)
      }
    }

    results[idx] = {
      sentiment: Math.max(0, Math.min(100, Math.round(score))),
      positiveRatio: Math.max(0, Math.min(1, positiveRatio)),
      mentionedPlayerIds,
      topQuote,
      language,
    }
  }

  return results
}
