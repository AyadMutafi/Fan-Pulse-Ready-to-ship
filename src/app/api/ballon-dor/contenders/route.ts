import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthorized } from '@/lib/admin-auth'
import { db } from '@/lib/db'

export async function GET(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    let contenders = await db.ballonDorContender.findMany({
      where: { isActive: true },
      orderBy: { ballonDorScore: 'desc' },
      include: { _count: { select: { weeklySnapshots: true } } },
    })

    return NextResponse.json({ contenders })
  } catch (err) {
    console.error('[ballon-dor/contenders] GET failed:', err)
    return NextResponse.json(
      { error: 'Failed to load contenders' },
      { status: 500 },
    )
  }
}

export async function POST(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = await request.json()
    const {
      id,
      name,
      clubName,
      clubCode,
      nationCode,
      position,
      adminNotes,
      manualBuzzScore,
      verifiedMatchFact,
      reason,
      isActive,
    } = body

    if (!name || !clubName || !nationCode) {
      return NextResponse.json(
        { error: 'name, clubName, nationCode are required' },
        { status: 400 },
      )
    }

    if (manualBuzzScore != null)
      return NextResponse.json(
        { error: 'Manual scores are unavailable under A1' },
        { status: 400 },
      )
    let contender
    if (id) {
      contender = await db.ballonDorContender.update({
        where: { id },
        data: {
          name,
          clubName,
          clubCode: clubCode || '',
          nationCode,
          position: position || 'ST',
          adminNotes: adminNotes ?? null,
          manualBuzzScore: null,
          ballonDorScore: null,
          verifiedMatchFact: verifiedMatchFact ?? '',
          reason: reason ?? '',
          isActive: isActive ?? true,
        },
      })
    } else {
      contender = await db.ballonDorContender.create({
        data: {
          name,
          clubName,
          clubCode: clubCode || '',
          nationCode,
          position: position || 'ST',
          adminNotes: adminNotes ?? null,
          manualBuzzScore: null,
          ballonDorScore: null,
          verifiedMatchFact: verifiedMatchFact ?? '',
          reason: reason ?? '',
          isActive: isActive ?? true,
        },
      })
    }

    return NextResponse.json({ contender })
  } catch (err) {
    console.error('[ballon-dor/contenders] POST failed:', err)
    return NextResponse.json(
      { error: 'Failed to save contender' },
      { status: 500 },
    )
  }
}

export async function DELETE(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    if (!id)
      return NextResponse.json(
        { error: 'id query param is required' },
        { status: 400 },
      )
    await db.ballonDorContender.update({
      where: { id },
      data: { isActive: false },
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[ballon-dor/contenders] DELETE failed:', err)
    return NextResponse.json(
      { error: 'Failed to remove contender' },
      { status: 500 },
    )
  }
}
