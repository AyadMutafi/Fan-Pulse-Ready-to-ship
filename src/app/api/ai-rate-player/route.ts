import { NextResponse } from 'next/server'
import { UNASSESSED } from '@/lib/metric-availability'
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
