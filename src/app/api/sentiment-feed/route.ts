import { NextResponse } from 'next/server'
// Legacy match totals and on-pitch events have no social post membership.
export function GET() {
  return NextResponse.json({
    lastUpdated: null,
    mentionVolume: { total: null, perTeam: {} },
    topPulse: { overallPositive: null, pulseShift: null, totalEvents: null },
    trendingPlayers: [],
    recentEvents: [],
    topMovers: { positive: [], negative: [] },
    sources: [],
    matchCount: null,
    playerCount: null,
    status: 'Collection unavailable',
  })
}
