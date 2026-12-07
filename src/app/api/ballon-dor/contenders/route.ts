import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthorized } from '@/lib/admin-auth'
import { db } from '@/lib/db'
import { activeEditionYear } from '@/lib/ballon-dor-publication'

export async function GET(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const contenders = await db.ballonDorContender.findMany({
      where: { isActive: true },
      orderBy: { ballonDorScore: 'desc' },
      include: {
        _count: { select: { weeklySnapshots: true } },
        sources: { where: { isActive: true, analysisError: null }, select: { content: true, extractedData: true } },
      },
    })
    const audit = await db.ballonDorEditorialAudit.findMany({
      orderBy: { createdAt: 'desc' }, take: 30,
      select: { contenderId: true, actor: true, action: true, createdAt: true },
    })
    return NextResponse.json({
      contenders: contenders.map(({ sources, ...c }) => ({
        ...c,
        measuredScore: sources.some(s => s.content.trim() && s.extractedData !== '{}') && c.lastRecomputedAt > c.createdAt
          ? c.ballonDorScore : null,
      })),
      audit, activeEditionYear: activeEditionYear(),
    })
  } catch (err) {
    console.error('[ballon-dor/contenders] GET failed:', err)
    return NextResponse.json({ error: 'Failed to load contenders' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const body = await request.json()
    const { id, name, clubName, clubCode, nationCode, position, adminNotes, manualBuzzScore, manualBuzzExpiresAt, editionYear, verifiedMatchFact, reason, isActive } = body

    if (!name || !clubName || !nationCode) {
      return NextResponse.json({ error: 'name, clubName, nationCode are required' }, { status: 400 })
    }

    const score = manualBuzzScore === null || manualBuzzScore === undefined || manualBuzzScore === '' ? null : Number(manualBuzzScore)
    const expiresAt = score === null ? null : new Date(manualBuzzExpiresAt)
    const year = editionYear === null || editionYear === undefined || editionYear === '' ? null : Number(editionYear)
    if (year !== null && (!Number.isInteger(year) || year < 2000 || year > 2199)) {
      return NextResponse.json({ error: 'Edition year must be between 2000 and 2199' }, { status: 400 })
    }
    if (score !== null && (!Number.isInteger(score) || score < 0 || score > 100 ||
        !String(adminNotes ?? '').trim() || !Number.isFinite(expiresAt!.getTime()) || expiresAt! <= new Date())) {
      return NextResponse.json({ error: 'Editorial priority requires a 0–100 integer, public reason, and future expiry' }, { status: 400 })
    }
    const data = {
      name: String(name).trim(), clubName: String(clubName).trim(), clubCode: clubCode || '',
      nationCode: String(nationCode).trim(), position: position || 'ST',
      adminNotes: score === null ? null : String(adminNotes).trim(),
      manualBuzzScore: score, manualBuzzExpiresAt: expiresAt, editionYear: year,
      verifiedMatchFact: verifiedMatchFact ?? '', reason: reason ?? '', isActive: isActive ?? true,
    }
    const contender = await db.$transaction(async tx => {
      const before = id ? await tx.ballonDorContender.findUniqueOrThrow({ where: { id } }) : null
      const saved = id
        ? await tx.ballonDorContender.update({ where: { id }, data })
        : await tx.ballonDorContender.create({ data })
      await tx.ballonDorEditorialAudit.create({ data: {
        contenderId: saved.id, actor: 'admin', action: before ? 'update' : 'create',
        beforeJson: before ? JSON.stringify(before) : null, afterJson: JSON.stringify(saved),
      } })
      return saved
    })

    return NextResponse.json({ contender })
  } catch (err) {
    console.error('[ballon-dor/contenders] POST failed:', err)
    return NextResponse.json({ error: 'Failed to save contender' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'id query param is required' }, { status: 400 })
    await db.$transaction(async tx => {
      const before = await tx.ballonDorContender.findUniqueOrThrow({ where: { id } })
      const after = await tx.ballonDorContender.update({ where: { id }, data: { isActive: false } })
      await tx.ballonDorEditorialAudit.create({ data: {
        contenderId: id, actor: 'admin', action: 'deactivate',
        beforeJson: JSON.stringify(before), afterJson: JSON.stringify(after),
      } })
    })
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[ballon-dor/contenders] DELETE failed:', err)
    return NextResponse.json({ error: 'Failed to remove contender' }, { status: 500 })
  }
}
