import { osmUserAgent, tileUrl } from '@/lib/area/osm'
import { readTileToken, tileAllowed } from '@/lib/area/token'
import { getPayloadClient } from '@/lib/payload'

export const dynamic = 'force-dynamic'

const WEEK = 7 * 24 * 3600
const MAX_TILES = 600
/** Kafelki w pamięci procesu (ok. 10 MB): zasady OpenStreetMap wymagają zapamiętywania na min. 7 dni. */
const tiles = new Map<string, { body: ArrayBuffer; until: number }>()

const refuse = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })

export async function GET(_: Request, { params }: { params: Promise<{ token: string; z: string; x: string; y: string }> }) {
  const p = await params
  const y = /^(\d+)\.png$/.exec(p.y)?.[1]
  const area = readTileToken(p.token, (await getPayloadClient()).secret)
  if (!area || !y || !/^\d+$/.test(p.z) || !/^\d+$/.test(p.x)) return refuse(404)
  const [z, x, row] = [Number(p.z), Number(p.x), Number(y)]
  if (!tileAllowed(z, x, row, area)) return refuse(404)

  const key = `${z}/${x}/${row}`
  let hit = tiles.get(key)
  if (!hit || hit.until < Date.now()) {
    try {
      const res = await fetch(tileUrl(z, x, row), { headers: { 'User-Agent': osmUserAgent() }, signal: AbortSignal.timeout(10_000), cache: 'no-store' })
      if (!res.ok || !res.headers.get('content-type')?.startsWith('image/png')) return refuse(502)
      hit = { body: await res.arrayBuffer(), until: Date.now() + WEEK * 1000 }
    } catch {
      return refuse(502)
    }
    tiles.delete(key)
    tiles.set(key, hit)
    if (tiles.size > MAX_TILES) tiles.delete(tiles.keys().next().value!)
  }
  return new Response(hit.body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': `public, max-age=${WEEK}, immutable` } })
}
