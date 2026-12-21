import { refreshRatings } from '@/lib/epl-rating-store'

export const runtime = 'nodejs'
export const maxDuration = 120
export async function POST(request:Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('x-cron-secret') !== secret) return Response.json({error:'Unauthorized'},{status:401})
  const key = process.env.API_FOOTBALL_KEY?.trim()
  if (!key) return Response.json({error:'Missing API_FOOTBALL_KEY'},{status:503})
  try {
    const result = await refreshRatings(key)
    console.info('[ratings]', result)
    return Response.json(result,{status:'failed' in result && result.failed ? 502 : 200})
  } catch {
    console.error('[ratings] Sync failed. Check provider access, quota and Turso.')
    return Response.json({error:'Rating refresh failed'},{status:502})
  }
}
