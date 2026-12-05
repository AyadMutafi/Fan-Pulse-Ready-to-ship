import { NextResponse } from 'next/server'
import { UNASSESSED } from '@/lib/metric-availability'
export const dynamic = 'force-dynamic'
export async function GET() {
  return NextResponse.json({
    ...UNASSESSED,
    goals: [],
    stats: {
      totalGoals: null,
      totalLeagues: null,
      totalSources: null,
      topScorers: null,
    },
  })
}
