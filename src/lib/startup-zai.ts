/**
 * Ensure the Z.ai SDK config file exists.
 *
 * The z-ai-web-dev-sdk reads its config from a `.z-ai-config` JSON file
 * (NOT from env vars). It checks 3 paths:
 *   1. {process.cwd()}/.z-ai-config
 *   2. {os.homedir()}/.z-ai-config
 *   3. /etc/.z-ai-config
 *
 * On the Z.ai sandbox, /etc/.z-ai-config exists with a session token.
 * On Render/production, NONE of these files exist → ZAI.create() throws
 * "Configuration file not found" → page_reader/web_search fail with
 * "Z.ai SDK unavailable".
 *
 * This function creates the config file from env vars if it doesn't exist.
 * Set ZAI_API_KEY (and optionally ZAI_BASE_URL) in the Render dashboard.
 */
export async function ensureZaiConfig(): Promise<void> {
  const fs = await import('node:fs')
  const path = await import('node:path')
  const os = await import('node:os')

  const configPaths = [
    path.join(process.cwd(), '.z-ai-config'),
    path.join(os.homedir(), '.z-ai-config'),
    '/etc/.z-ai-config',
  ]

  // Check if any config file already exists (Z.ai sandbox has /etc/.z-ai-config)
  for (const p of configPaths) {
    try {
      if (fs.existsSync(/* turbopackIgnore: true */ p)) {
        const content = fs.readFileSync(/* turbopackIgnore: true */ p, 'utf-8')
        const config = JSON.parse(content)
        if (config.baseUrl && config.apiKey) {
          console.log(`[instrumentation] Z.ai config found at ${p}`)
          return // Already configured
        }
      }
    } catch {
      // Continue checking
    }
  }

  // No config file found — create one from env vars.
  // The Z.ai SDK requires a config with: baseUrl, apiKey, and optionally
  // token, chatId, userId (for session-based auth used on the Z.ai platform).
  //
  // On production (Render), set these env vars:
  //   ZAI_API_KEY   — the API key (or "Z.ai" if using session token)
  //   ZAI_TOKEN     — the JWT session token (from /etc/.z-ai-config on sandbox)
  //   ZAI_CHAT_ID   — the chat session ID
  //   ZAI_USER_ID   — the user ID
  //   ZAI_BASE_URL  — defaults to https://internal-api.z.ai/v1
  const apiKey = process.env.ZAI_API_KEY
  if (!apiKey) {
    console.warn('[instrumentation] ZAI_API_KEY env var not set — Z.ai SDK features (page_reader, web_search) will be unavailable')
    return
  }

  const config: Record<string, string> = {
    baseUrl: process.env.ZAI_BASE_URL || 'https://internal-api.z.ai/v1',
    apiKey,
  }

  // Optional session-based auth fields (needed for the Z.ai platform token)
  if (process.env.ZAI_TOKEN) config.token = process.env.ZAI_TOKEN
  if (process.env.ZAI_CHAT_ID) config.chatId = process.env.ZAI_CHAT_ID
  if (process.env.ZAI_USER_ID) config.userId = process.env.ZAI_USER_ID

  // Write to the first writable path (cwd is always writable)
  const targetPath = configPaths[0] // {cwd}/.z-ai-config
  try {
    fs.writeFileSync(targetPath, JSON.stringify(config), { mode: 0o600 })
    console.log(`[instrumentation] ✓ Created Z.ai config at ${targetPath} from env vars`)
  } catch (err) {
    console.error(`[instrumentation] Failed to write Z.ai config to ${targetPath}:`, err)
  }
}
