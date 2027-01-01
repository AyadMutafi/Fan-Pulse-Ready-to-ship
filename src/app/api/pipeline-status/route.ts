import { ballotSeason } from '@/lib/player-ballot'
import { boardHistory } from '@/lib/board-history'
import { getClientIp, rateLimit } from '@/lib/rate-limit'
import type { NextRequest } from 'next/server'

export async function GET(request: NextRequest) {
  if (!rateLimit('pipeline-status:' + getClientIp(request), 20, 60000).ok)
    return Response.json({error:'Too many requests'}, {status:429})
  try {
    const { pipeline } = await boardHistory(0, 'top')
    return Response.json({...pipeline,season:ballotSeason}, {headers:{'Cache-Control':'public, s-maxage=60'}})
  } catch {
    return Response.json({error:'Pipeline status unavailable'}, {status:503})
  }
}
