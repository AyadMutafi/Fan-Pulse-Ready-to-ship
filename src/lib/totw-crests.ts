// Same verified code → crest mapping as club-logos.ts. Local copies make PNG
// export independent of CDN CORS. Source URLs and hashes accompany the assets.
const LOCAL_CODES = new Set(['ARS', 'AVL', 'BRE', 'CHE', 'CRY', 'EVE', 'FUL', 'LIV', 'MCI', 'MUN', 'NEW', 'NFO', 'TOT', 'WHU', 'WOL', 'LEE', 'SUN'])
// Official FPL team codes, 2026/27 bootstrap. Keep local export fallback.
export function leagueBadge(code:string){
 const ids:Record<string,number>={BHA:36,BOU:91,HUL:88,COV:9,IPS:40,SUN:56}
 return ids[code] ? 'https://resources.premierleague.com/premierleague/badges/t'+ids[code]+'.png' : null
}
export function getTOTWCrestUrl(code: string): string | null {
  const normalized = code.toUpperCase()
  return LOCAL_CODES.has(normalized) ? `/crests/epl/${normalized}.png` : null
}
