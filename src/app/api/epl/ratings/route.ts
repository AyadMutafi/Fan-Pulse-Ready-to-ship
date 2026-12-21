import { ratingsSummary } from '@/lib/epl-rating-store'
export const dynamic = 'force-dynamic'
export async function GET() {
  try {
    const {coverage,leaders} = await ratingsSummary()
    return Response.json({coverage,leaders},{headers:{'Cache-Control':'public, s-maxage=120'}})
  } catch {
    return Response.json({error:'Ratings unavailable'},{status:503})
  }
}
