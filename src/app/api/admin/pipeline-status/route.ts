import { requireAdmin } from '@/lib/admin-auth'
import { adminPipeline } from '@/lib/pipeline-read'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const denied = requireAdmin(request)
  if (denied) return denied
  const headers = { 'Cache-Control': 'private, no-store' }
  try {
    return Response.json(await adminPipeline(), { headers })
  } catch {
    return Response.json({ error: 'Pipeline status unavailable' }, { status: 503, headers })
  }
}
