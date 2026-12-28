export function voteConfig(env: Record<string, string | undefined>) {
  const url = env.TURSO_DATABASE_URL?.trim()
  const authToken = env.TURSO_AUTH_TOKEN?.trim()
  if (!url && !authToken && !env.RENDER && !env.RENDER_SERVICE_ID && env.NODE_ENV !== 'production') return null
  if (!url || !authToken || !/^(?:libsql|https):\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.turso\.io\/?$/i.test(url)) {
    throw new Error('Durable vote storage requires a Turso database URL and token')
  }
  return { url: url.replace(/^libsql:/i, 'https:'), authToken }
}

// Local TransferSaga IDs are generated again on redeploy. Use the same
// natural key as the saga uniqueness constraint, including both fields.
export function transferKey(saga: {playerName: string; toClubCode: string}) {
  return JSON.stringify([saga.playerName, saga.toClubCode])
}
