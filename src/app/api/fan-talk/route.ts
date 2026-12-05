import { NextResponse } from 'next/server'
import { UNASSESSED } from '@/lib/metric-availability'
export const dynamic = 'force-dynamic'
export async function GET() {
  return NextResponse.json({
    ...UNASSESSED,
    posts: [],
    total: null,
    sentiment: null,
    summary: null,
    lastRefreshedAt: null,
  })
}
