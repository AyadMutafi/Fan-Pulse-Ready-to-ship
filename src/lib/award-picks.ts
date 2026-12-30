export const awards = ['Ballon d’Or', 'The Best FIFA'] as const
export type Picks = [string[],string[]]

export function playerKey(name: string) {
  return name.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
}

export function cleanPicks(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const result = new Map<string,string>()
  for(const entry of value){
    if(typeof entry!=='string') continue
    const name=entry.trim().replace(/\s+/g,' ')
    const key=playerKey(name)
    if(name.length>50 || key.length<2 || result.has(key) || !/^[\p{L}\p{M} .’'\u2010-]+$/u.test(name))continue
    result.set(key,name)
    if(result.size===5)break
  }
  return [...result.values()]
}

export function readPicks(value: string | null): Picks {
  let pair: unknown
  try { pair = JSON.parse(value ?? '[]') } catch { return [[],[]] }
  return Array.isArray(pair) ? [cleanPicks(pair[0]),cleanPicks(pair[1])] : [[],[]]
}
