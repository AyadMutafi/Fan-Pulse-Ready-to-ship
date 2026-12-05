import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthorized } from '@/lib/admin-auth'
export async function GET(request: NextRequest) {
  if (!isAdminAuthorized(request))
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(
    {
      score: null,
      status: 'Awaiting enough fan reactions',
      error: 'Legacy buzz rankings lack A1 evidence',
    },
    { status: 409 },
  )
}
export async function POST(request: NextRequest) {
  if (!isAdminAuthorized(request))
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(
    {
      score: null,
      status: 'Awaiting enough fan reactions',
      error: 'Legacy buzz rankings lack A1 evidence',
    },
    { status: 409 },
  )
}
