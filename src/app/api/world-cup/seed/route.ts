import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthorized } from '@/lib/admin-auth'
export async function POST(request: NextRequest) {
  if (!isAdminAuthorized(request))
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(
    { error: 'Static sentiment seeds are excluded under A1' },
    { status: 409 },
  )
}
