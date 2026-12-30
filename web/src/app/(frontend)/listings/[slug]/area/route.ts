import { getArea } from '@/lib/area/service'
import { getT } from '@/lib/locale'
import { getCurrentUser, getPayloadClient } from '@/lib/payload'
import { getPublicListing } from '@/lib/publicData'
import { areaVisible } from '@/lib/testSite'

export const dynamic = 'force-dynamic'

/** Mapa i konkurencja w okolicy ogłoszenia (JSON dla AreaAnalysis.tsx). Widoczność jak na stronie oferty. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' }
  if (!areaVisible(req.headers)) return Response.json({ status: 'unavailable' }, { status: 404, headers })
  const { slug } = await params
  const [{ locale }, user, payload] = await Promise.all([getT(), getCurrentUser(), getPayloadClient()])
  const listing = user
    ? (await payload.find({ collection: 'listings', where: { slug: { equals: slug } }, limit: 1, depth: 0, user, overrideAccess: false, pagination: false })).docs[0]
    : await getPublicListing(slug, locale)
  if (!listing) return Response.json({ status: 'unavailable' }, { status: 404, headers })
  const area = await getArea(payload, listing.id, locale)
  return Response.json(area, { status: area.status === 'pending' ? 202 : 200, headers })
}
