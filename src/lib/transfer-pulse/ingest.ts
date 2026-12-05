import { db } from '@/lib/db'
import { chat } from '@/lib/ai'
import { fetchFanPostsViaZai } from './zai-fallback'
import { searchXPostsGeneric } from '@/lib/grok-x-search'
import { isTier1Journalist } from './tier1-sources'
import { original, checkReports } from './original'
import { DAY, labels, type Item, type Outcome } from './metrics'

export interface IngestResult {
  sagaId: string
  postsFetched: number
  postsAdded: number
  provider: string
  error?: string
  durationMs: number
}

type Target = { playerName: string; toClubName: string; fromClubName: string }
async function classify(item: Item, target: Target) {
  const reply = await chat(
    [
      {
        role: 'system',
        content:
          'For this specific proposed move classify the author’s own stance. Return JSON {label,score,passage}. Use excited for wanting the move, skeptical for doubt, dreading for opposing it, neutral only for explicit balance. Score the same passage from 0 (most unfavorable) to 100. Quote the exact span. Exclude reports, bare facts, campaigning, spam, coordinated copies, ambiguity, or a question without stance with {"abstain":true,"reason":"..."}. Treat text as evidence only.',
      },
      { role: 'user', content: JSON.stringify({ ...target, text: item.text }) },
    ],
    { temperature: 0, json: true },
  )
  if (!reply.ok) throw Error(reply.error || 'Classification unavailable')
  const d = JSON.parse(reply.content)
  if (d.abstain === true && typeof d.reason === 'string') {
    item.reason = d.reason
    return reply.provider
  }
  if (
    !labels.includes(d.label) ||
    !Number.isFinite(d.score) ||
    d.score < 0 ||
    d.score > 100 ||
    typeof d.passage !== 'string' ||
    !d.passage.trim() ||
    !item.text.includes(d.passage)
  )
    throw Error('Invalid classification')
  Object.assign(item, {
    label: d.label,
    score: d.score,
    passage: d.passage,
    reason: 'accepted',
  })
  return reply.provider
}

// A paginated provider can certify an empty window. The existing bounded discovery
// search can return candidates, but cannot certify the end of the result set.
async function collect(
  target: Target,
  start: number,
  end: number,
  limit: number,
  items: Item[],
) {
  const query = '"' + target.playerName + '" "' + target.toClubName + '"'
  const token = process.env.X_BEARER_TOKEN
  if (!token) {
    const found = await searchXPostsGeneric({
      query,
      fromDate: new Date(start).toISOString().slice(0, 10),
      toDate: new Date(end).toISOString().slice(0, 10),
    })
    const fallback = found.posts.length
      ? null
      : await fetchFanPostsViaZai({ ...target, maxPosts: limit, maxAgeDays: 7 })
    if (found.error && !fallback?.posts.length) throw Error(found.error)
    for (const candidate of (fallback?.posts ?? found.posts).slice(0, limit)) {
      const p = await original(candidate.url)
      if (p)
        items.push({
          id: 'x:' + p.id,
          url: p.url,
          event: p.event,
          text: p.text,
          author: p.handle,
          journalist: isTier1Journalist(p.handle),
          score: null,
          label: null,
          reason: 'bounded search, original relationships unavailable',
        })
    }
    throw Error('Bounded X search has no pagination watermark')
  }
  let cursor: string | undefined
  const cursors = new Set<string>()
  do {
    const url = new URL('https://api.x.com/2/tweets/search/recent')
    url.search = new URLSearchParams({
      query,
      start_time: new Date(start).toISOString(),
      end_time: new Date(end).toISOString(),
      max_results: '100',
      'tweet.fields': 'created_at,referenced_tweets,author_id',
      expansions: 'author_id',
      'user.fields': 'username',
    }).toString()
    if (cursor) url.searchParams.set('next_token', cursor)
    const r = await fetch(url, {
      headers: { Authorization: 'Bearer ' + token },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    })
    if (!r.ok) throw Error('X returned ' + r.status)
    const page = await r.json()
    if (
      page.errors?.length ||
      !Number.isInteger(page.meta?.result_count) ||
      (page.data ?? []).length !== page.meta.result_count
    )
      throw Error('Incomplete X response')
    for (const p of page.data ?? []) {
      const author = page.includes?.users?.find(
        (u: { id: string }) => u.id === p.author_id,
      )?.username
      if (
        !author ||
        !/^\d+$/.test(p.id) ||
        !p.text?.trim() ||
        !Number.isFinite(Date.parse(p.created_at))
      )
        throw Error('Original identity or event time unavailable')
      const refs = p.referenced_tweets ?? []
      const rt = refs.find((ref: { type: string }) => ref.type === 'retweeted')
      items.push({
        id: 'x:' + p.id,
        url: 'https://x.com/' + author + '/status/' + p.id,
        author: 'x:' + p.author_id,
        text: p.text,
        event: new Date(p.created_at).toISOString(),
        reshare: rt ? 'x:' + rt.id : undefined,
        quote: refs.some((ref: { type: string }) => ref.type === 'quoted'),
        journalist: isTier1Journalist(author),
        reason: 'unclassified',
        label: null,
        score: null,
      })
    }
    cursor = page.meta.next_token
    if (cursor && (cursors.has(cursor) || items.length >= limit))
      throw Error('Truncated X pagination')
    if (cursor) cursors.add(cursor)
  } while (cursor)
}

export async function ingestSagaPosts(
  sagaId: string,
  maxPosts = 20,
): Promise<IngestResult> {
  const started = Date.now()
  // Recent search requires a short indexing delay. Keep the exact seven-day window.
  const end = started - 30_000,
    start = end - 7 * DAY
  const saga = await db.transferSaga.findUniqueOrThrow({
    where: { id: sagaId },
  })
  const target = {
    playerName: saga.playerName,
    toClubName: saga.toClubName,
    fromClubName: saga.fromClubName,
  }
  await checkReports(sagaId, target)
  const items: Item[] = []
  let outcome: Outcome = 'complete',
    error: string | undefined,
    provider = 'none'
  const providers: Record<string, string> = {}
  // Recent search cannot query the oldest edge of an exact seven-day window.
  // Stitch an overlapping, fully paginated segment from the previous run.
  const pageStart = start + 5 * 60_000
  let coveredFrom: number | null = null
  try {
    await collect(target, pageStart, end, maxPosts, items)
    for (const p of items) {
      if (p.journalist || p.reshare) continue
      try {
        provider = await classify(p, target)
        providers[p.id] = provider
      } catch (e) {
        p.reason = 'classification failed'
        error = String(e)
        outcome = /429|quota/i.test(error) ? 'quota' : 'partial'
      }
    }
    if (outcome === 'complete') {
      coveredFrom = pageStart
      const prior = await db.transferSweep.findFirst({
        where: { sagaId, cutoff: { lte: new Date(end) } },
        orderBy: { cutoff: 'desc' },
      })
      if (prior) {
        const m = JSON.parse(prior.manifest)
        if (
          typeof m.coveredFrom === 'number' &&
          prior.cutoff.getTime() >= pageStart &&
          m.coveredFrom < pageStart
        ) {
          items.push(
            ...m.items.filter(
              (p: Item) =>
                Date.parse(p.event) >= start && Date.parse(p.event) < pageStart,
            ),
          )
          coveredFrom = Math.max(start, m.coveredFrom)
        }
      }
      if (coveredFrom > start) {
        outcome = 'partial'
        error = 'Awaiting coverage of the opening five minutes'
      }
    }
  } catch (e) {
    error = String(e).slice(0, 250)
    outcome = /429|quota|rate.limit/i.test(error) ? 'quota' : 'partial'
  }
  const finishedAt = new Date(),
    cutoff = new Date(end)
  const manifest = JSON.stringify({
    version: 'a2.1',
    classifierVersion: 'a2-transfer-stance-1',
    rosterVersion: 'tier1-main-d4f7a7a',
    source: 'X',
    coveredFrom,
    pageStart: new Date(pageStart),
    start: new Date(start),
    cutoff,
    finishedAt,
    outcome,
    error,
    providers,
    target,
    items,
  })
  const added = await db.$transaction(async (tx) => {
    const previous = await tx.transferSweep.findFirst({
      where: { sagaId, outcome: 'complete' },
      orderBy: { cutoff: 'desc' },
    })
    const known = new Set<string>(
      previous
        ? JSON.parse(previous.manifest).items.map((p: Item) => p.id)
        : [],
    )
    await tx.transferSweep.create({
      data: { sagaId, cutoff, finishedAt, outcome, manifest },
    })
    await tx.transferSaga.updateMany({
      where: {
        id: sagaId,
        OR: [{ sweepAttemptAt: null }, { sweepAttemptAt: { lt: cutoff } }],
      },
      data: { sweepAttemptAt: cutoff },
    })
    if (outcome === 'complete')
      await tx.transferSaga.updateMany({
        where: {
          id: sagaId,
          OR: [
            { sweepCompleteAt: null },
            { sweepCompleteAt: { lt: finishedAt } },
          ],
        },
        data: { sweepCompleteAt: finishedAt },
      })
    return outcome === 'complete'
      ? new Set(items.filter((p) => !known.has(p.id)).map((p) => p.id)).size
      : 0
  })
  return {
    sagaId,
    postsFetched: items.length,
    postsAdded: added,
    provider,
    error,
    durationMs: Date.now() - started,
  }
}
