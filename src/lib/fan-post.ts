import { isFakeAuthor } from './live-fan-talk'

const BLOCK_PATTERNS = [
  'blocked by network security',
  'log into instagram',
  'please enable javascript',
  'access denied',
  'attention required',
  'enable javascript and cookies',
  'are you a robot',
  'unusual traffic',
  'sorry, you have been blocked',
  'checking your browser',
  'cloudflare',
  'please verify you are a human',
  'request blocked',
  'see everyday moments from your close friends',
]

export function readablePost(post: { author: string; content: string }) {
  const content = post.content?.trim().toLowerCase()
  return !isFakeAuthor(post.author) && content?.length >= 40 &&
    !BLOCK_PATTERNS.some(pattern => content.includes(pattern))
}
