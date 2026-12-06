// Same verified code → crest mapping as club-logos.ts. Local copies make PNG
// export independent of CDN CORS. Source URLs and hashes accompany the assets.
const LOCAL_CODES = new Set(['ARS', 'AVL', 'BRE', 'CHE', 'CRY', 'EVE', 'FUL', 'LIV', 'MCI', 'MUN', 'NEW', 'NFO', 'TOT', 'WHU', 'WOL', 'LEE', 'SUN'])
export function getTOTWCrestUrl(code: string): string | null {
  const normalized = code.toUpperCase()
  return LOCAL_CODES.has(normalized) ? `/crests/epl/${normalized}.png` : null
}
