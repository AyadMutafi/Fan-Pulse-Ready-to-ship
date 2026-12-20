import { isTier1Journalist } from './tier1-sources.ts'
import { sanitizeXPostUrlBatch, extractStatusIdFromXUrl } from '../validate-x-url.ts'

// Plausible Snowflakes alone cannot prove a report exists. Approve individual
// source URLs only after checking author, content, date and player in review.
export const reviewed = new Set((process.env.REVIEWED_TRANSFER_URLS ?? '').split(/\s+/).filter(Boolean))

export function publicSources<T extends { tier: number; url: string; journalistHandle: string }>(
  sources: T[], approved: ReadonlySet<string> = reviewed,
) {
  const urls = sanitizeXPostUrlBatch(sources.map(s => s.url))
  return sources.filter((s, i) => {
    if (!urls[i] || !approved.has(s.url) || s.tier !== 1 || !isTier1Journalist(s.journalistHandle)) return false
    return !extractStatusIdFromXUrl(s.url) ||
      new URL(s.url).pathname.split('/')[1].toLowerCase() === s.journalistHandle.replace(/^@/, '').toLowerCase()
  })
}

export function reporterCount(sources: { journalistHandle: string }[]) {
  return new Set(sources.map(s => s.journalistHandle.replace(/^@/, '').toLowerCase())).size
}
