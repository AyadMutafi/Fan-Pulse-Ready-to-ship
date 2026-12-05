import { NextResponse } from 'next/server'
import { UNASSESSED } from '@/lib/metric-availability'
export const dynamic = 'force-dynamic'
export async function GET() {
  return NextResponse.json({
    ...UNASSESSED,
    elite: { players: [], formation: null },
    crisis: { players: [], formation: null },
    tournamentFacts: null,
    generatedAt: null,
  })
}
