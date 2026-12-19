/**
 * Verify xAI authentication, sentiment scoring and Responses API X Search.
 * Exit 0: all pass; 1: genuine failure; 2: confirmed billing block; other 403 causes exit 1.
 * Run with XAI_API_KEY in the environment; no key is written to disk.
 */
import 'dotenv/config'

const BILLING_MESSAGE = 'BLOCKED: billing (HTTP 403) — insufficient credits or spending limit reached; team billing action required at console.x.ai (team 4b7b2471-485a-4280-b740-eb8c747d3931)'
const QUERY = 'Find real X (Twitter) posts about Bukayo Saka Arsenal EPL fan reactions. Look for reactions from Arsenal supporters. Return up to 3 real posts.'
const POST_URL = /^https:\/\/(x\.com|twitter\.com)\/[^/]+\/status\/\d+/i

type JsonObject = Record<string, unknown>
function object(value: unknown): JsonObject {
  return value !== null && typeof value === 'object' ? value as JsonObject : {}
}

type ForbiddenReason = 'billing' | 'regional' | 'access'

/** A status alone cannot establish billing. Unknown/empty bodies fail closed. */
export function classifyForbidden(body: string): ForbiddenReason {
  const plain = body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
  if (/not available in your (?:region|country)|(?:region|country) (?:is )?not supported|unsupported (?:region|country)|geo(?:graphical)?[_ -]?(?:blocked|restricted)/i.test(plain)) {
    return 'regional'
  }
  // HTML gateways are not evidence of a provider billing decision.
  if (/<!doctype html|<html[\s>]/i.test(body)) return 'access'
  let evidence = plain
  try {
    const json = object(JSON.parse(body))
    const error = object(json.error)
    evidence = [json.code, json.message, typeof json.error === 'string' ? json.error : '', error.code, error.message]
      .filter(value => typeof value === 'string').join(' ')
  } catch { /* Some providers return plain-text errors. */ }
  if (/insufficient[_ ]credits|zero credits|no (?:remaining |available )?credits|used all (?:available )?credits|credits? (?:have been |are )?exhausted|credit_balance_exhausted|spending_limit_exceeded|billing_hard_limit_reached|(?:reached|exceeded) (?:its |your |the )?(?:monthly )?spending limit/i.test(evidence)) {
    return 'billing'
  }
  return 'access'
}

async function forbiddenError(response: Response): Promise<Error> {
  const body = await response.text().catch(() => '')
  return Object.assign(new Error('HTTP 403'), { status: 403, reason: classifyForbidden(body) })
}

/** Injectable boundaries keep the diagnostic testable without credentials/network. */
export async function runDiagnostics(options: {
  apiKey?: string
  models?: string
  now?: Date
  request?: typeof fetch
  log?: (message: string) => void
} = {}): Promise<0 | 1 | 2> {
  const apiKey = options.apiKey ?? process.env.XAI_API_KEY
  const log = options.log ?? console.log
  // Redact even if an upstream response/error echoes the authorization value.
  const report = (message: string) => log(apiKey ? message.split(apiKey).join('[REDACTED]') : message)
  if (!apiKey) {
    report('FAIL: XAI_API_KEY is not set in the environment or .env')
    return 1
  }
  report(`XAI_API_KEY found: ${apiKey.length > 12 ? `${apiKey.slice(0, 8)}...${apiKey.slice(-4)}` : '[REDACTED]'}`)
  const request = options.request ?? fetch
  async function requestJson(path: string, body?: Record<string, unknown>) {
    const response = await request(`https://api.x.ai/v1/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(45_000),
    })
    if (response.status === 403) throw await forbiddenError(response)
    if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status })
    return object(await response.json())
  }
  let passed = 0
  let failed = 0
  let blocked = 0
  function recordError(err: unknown) {
    if (object(err).status === 403) {
      report('HTTP 403')
      const reason = object(err).reason
      if (reason === 'billing') {
        report(BILLING_MESSAGE)
        blocked++
      } else {
        report(reason === 'regional'
          ? 'BLOCKED: regional access (HTTP 403) — service unavailable from this region; authentication and billing are unverified.'
          : 'BLOCKED: access denied (HTTP 403) — permission or unknown restriction; billing is unverified.')
        failed++
      }
    } else {
      report(`FAIL: ${String(err)}`)
      failed++
    }
  }

  async function test1Sentiment() {
    report('\n--- Test 1: Sentiment scoring via grok-3-mini ---')
    try {
      const t0 = Date.now()
      const completion = await requestJson('chat/completions', {
        model: 'grok-3-mini',
        messages: [
          {
            role: 'system',
            content:
              'You are a sentiment analyzer. Reply ONLY with JSON: ' +
              '{"score": <0-100>, "label": "<positive|neutral|negative>", "confidence": <0-1>}. ' +
              'Score 100 = most positive, 0 = most negative.',
          },
          { role: 'user', content: 'Messi just scored an incredible hat-trick! What a legend!' },
        ],
        temperature: 0.2,
        max_tokens: 150,
      })
      const choices = Array.isArray(completion.choices) ? completion.choices : []
      const raw = String(object(object(choices[0]).message).content || '')
      const latency = Date.now() - t0
      report(`Latency: ${latency}ms`)
      report(`Raw response: ${raw}`)

      const cleaned = raw.replace(/```json/g, '').replace(/```/g, '').trim()
      let parsed: JsonObject
      try { parsed = object(JSON.parse(cleaned)) } catch { throw new Error('Malformed sentiment JSON') }
      if (parsed.score !== undefined && parsed.label) {
        report(`PASS: score=${parsed.score}, label=${parsed.label}, confidence=${parsed.confidence}`)
        passed++
      } else {
        report(`FAIL: missing fields`)
        failed++
      }
    } catch (err) {
      recordError(err)
    }
  }

  async function test2ResponsesSearch() {
    report('\n--- Test 2: Responses API X Search (Saka / Arsenal) ---')
    const fromDate = new Date((options.now ?? new Date()).getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const models = ((options.models ?? process.env.XAI_MODEL) || 'grok-4.5,grok-4.3')
      .split(',').map(s => s.trim()).filter(Boolean)
    report(`Query: ${QUERY}`)
    report(`from_date: ${fromDate}`)
    const systemPrompt = (
      'You are a social-media research agent. You have access to the x_search tool ' +
      'which performs REAL keyword and semantic search over X (Twitter) posts. ' +
      'USE THE TOOL — do not write any post content yourself.\n\n' +
      'After the tool returns results, output ONLY a JSON array of the posts you found. ' +
      'Each element must be an object with these fields (return up to 3 posts):\n' +
      '  "handle": string      — the author handle WITHOUT @, e.g. "faltyfootball"\n' +
      '  "url": string         — the real post URL, must match https://x.com/<handle>/status/<digits>\n' +
      '  "text": string        — the post text, verbatim or near-verbatim\n' +
      '  "posted_at": string|null — ISO 8601 timestamp if known, else null\n\n' +
      'STRICT RULES:\n' +
      '- Only include posts that the x_search tool actually returned. NEVER fabricate.\n' +
      '- If the tool returned fewer than requested, return fewer. Do not pad.\n' +
      '- Do not include retweet-only posts with no original commentary.\n' +
      '- Do not include your own commentary, headings, or markdown. Just the JSON array.'
    )
    try {
      let lastError = 'All models failed'
      for (const model of models) {
        report(`Model: ${model}`)
        const startedAt = Date.now()
        const response = await request('https://api.x.ai/v1/responses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            model,
            input: [{ role: 'system', content: systemPrompt }, { role: 'user', content: QUERY }],
            tools: [{ type: 'x_search', from_date: fromDate }],
            stream: false,
          }),
          signal: AbortSignal.timeout(45_000),
        })
        report(`HTTP ${response.status}; latency: ${Date.now() - startedAt}ms`)
        if (response.status === 403) {
          throw await forbiddenError(response)
        }
        if (!response.ok) {
          const body = await response.text().catch(() => '')
          lastError = response.status === 401 ? 'Auth failed (401)' : response.status === 429
            ? 'Rate limited (429)' : `HTTP ${response.status}: ${body.split(apiKey ?? '').join('[REDACTED]').slice(0, 300)}`
          // Match the production model-not-found predicate; do not retry auth/billing/rate limits.
          const lower = lastError.toLowerCase()
          if (lower.includes('model_not_found') || lower.includes('does not exist') ||
              lower.includes('not available') || lower.includes('unknown model') || /404/.test(lower)) {
            report(`Model ${model} unavailable, trying next`)
            continue
          }
          throw new Error(lastError)
        }
        const json = object(await response.json())
        if (!Array.isArray(json.output)) throw new Error('Malformed response: no output array')
        let textContent = ''
        for (const value of json.output) {
          const item = object(value)
          if (item.type === 'message' && item.role === 'assistant') {
            if (Array.isArray(item.content)) {
              for (const value of item.content) {
                const c = object(value)
                if (c.type === 'output_text' && typeof c.text === 'string') textContent += c.text
              }
            } else if (typeof item.content === 'string') textContent += item.content
          }
        }
        if (!textContent && typeof json.text === 'string') textContent = json.text
        if (!textContent.trim()) throw new Error('Empty assistant output')
        const cleaned = textContent.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '')
        const start = cleaned.indexOf('['), end = cleaned.lastIndexOf(']')
        if (start < 0 || end <= start) throw new Error('Malformed post JSON array')
        let arr: unknown
        try { arr = JSON.parse(cleaned.slice(start, end + 1)) } catch { throw new Error('Malformed post JSON array') }
        if (!Array.isArray(arr)) throw new Error('Malformed post JSON array')
        // Count the actual array before validation, deduplication and the 3-post cap.
        // Production rawCount is already structurally filtered; this diagnostic exposes both stages.
        const seen = new Set<string>()
        const posts: { url: string; handle: string; text: string }[] = []
        for (const value of arr) {
          const item = object(value)
          const url = String(item.url || '').trim()
          const handle = String(item.handle || '').trim().replace(/^@/, '')
          const text = String(item.text || item.content || '').trim()
          if (!POST_URL.test(url) || !handle || text.length < 15 || seen.has(url)) continue
          seen.add(url)
          posts.push({ url, handle, text })
        }
        const valid = posts.slice(0, 3)
        report(`rawCount: ${arr.length}; validCount: ${valid.length}`)
        for (const post of valid) {
          report(`  @${post.handle}: ${post.text}`)
          report(`  URL: ${post.url}`)
        }
        report(valid.length ? 'PASS: X Search returned URL-validated posts (review text for Arsenal relevance).' :
          'PASS: X Search completed; 0 valid posts is an honest finding, not evidence of coverage.')
        passed++
        return
      }
      throw new Error(lastError)
    } catch (err) {
      recordError(err)
    }
  }

  async function test3ModelList() {
    report('\n--- Test 3: List available models (verifies API key) ---')
    try {
      const t0 = Date.now()
      const list = await requestJson('models')
      const latency = Date.now() - t0
      const models: string[] = []
      if (!Array.isArray(list.data)) throw new Error('Malformed model list')
      for (const m of list.data) {
        const id = object(m).id
        if (typeof id === 'string') models.push(id)
      }
      report(`Latency: ${latency}ms`)
      report(`Available models: ${models.join(', ')}`)
      if (models.some((m) => m.includes('grok-3-mini'))) {
        report('PASS: grok-3-mini is available')
        passed++
      } else {
        report(`FAIL: grok-3-mini not in model list`)
        failed++
      }
    } catch (err) {
      recordError(err)
    }
  }

  await test3ModelList() // cheap call first, validates key
  await test1Sentiment()
  await test2ResponsesSearch()
  report(`\n=== Results: ${passed} passed, ${failed} failed, ${blocked} billing blocked ===`)
  // Genuine failures remain visible even when another test is billing-blocked.
  const exitCode = failed > 0 ? 1 : blocked > 0 ? 2 : 0
  report(`Exit code: ${exitCode}`)
  return exitCode
}

if (require.main === module) {
  runDiagnostics().then(code => { process.exitCode = code }).catch(() => {
    // Never dump an unhandled error/stack that could contain credentials.
    console.error('FAIL: diagnostic setup failed')
    process.exitCode = 1
  })
}
