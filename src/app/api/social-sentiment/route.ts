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
    posts: [],
    summaries: [],
    totalPosts: null,
    avgSentiment: null,
  })
  setCorsHeaders(response, request)
  return response
}
import { isAdminAuthorized } from '@/lib/admin-auth'
import type { NextRequest } from 'next/server'
export async function POST(request: NextRequest) {
  if (!isAdminAuthorized(request))
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(
    { ...UNASSESSED, error: 'Evidence-backed computation is unavailable' },
    { status: 409 },
  )
}
