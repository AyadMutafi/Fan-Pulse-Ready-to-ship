import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthorized } from '@/lib/admin-auth'

// The legacy keyword/volume heuristic wrote a fabricated score into
// ballonDorScore. Use the sourced recompute endpoint instead.
export async function POST(request: NextRequest) {
  if (!isAdminAuthorized(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json({ error: 'Legacy buzz refresh retired. Use /api/admin/ballon-dor/recompute with verified sources.' }, { status: 410 })
}
