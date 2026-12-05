import { NextResponse } from 'next/server'
import { UNASSESSED } from '@/lib/metric-availability'
export async function GET() {
  return NextResponse.json({ ...UNASSESSED, events: [] })
}
