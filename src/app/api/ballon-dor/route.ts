import { NextResponse } from 'next/server'
import { UNASSESSED } from '@/lib/metric-availability'
import { handleOptions, setCorsHeaders } from '@/lib/cors'
export const dynamic = 'force-dynamic'
export async function OPTIONS(request: Request) {
  return handleOptions(request)
}
// Existing rows have no reconciled A1 manifest. Preserve them for audit only.
export async function GET(request: Request) {
  const response = NextResponse.json({
    ...UNASSESSED,
    contenders: [],
    movers: { biggestRiser: null, biggestFaller: null },
    framing: {
      title: 'Fans’ Choice',
      subtitle: 'Awaiting enough fan reactions',
      tagline: 'Ratings awaiting evidence',
      disclaimer: 'Race standings await calibration and CTO adoption.',
      lastUpdated: null,
      ceremonyDate: null,
    },
  })
  setCorsHeaders(response, request)
  return response
}
