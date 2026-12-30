import { ALLOW_CACHED, osmHeaders, tileUrl } from '@/lib/area/osm'
import { readTileToken, tileAllowed } from '@/lib/area/token'
import { getPayloadClient } from '@/lib/payload'
import { areaVisible } from '@/lib/testSite'

export const dynamic = 'force-dynamic'

/**
 * Zasady operations.osmfoundation.org/policies/tiles dla pośrednika: przedstaw się nazwą strony, wyślij Referer,
 * szanuj czas ważności (max-age), a po nim pytaj z ETag. Pobieramy tylko kafelki, które ktoś ogląda.
 */
const WEEK = 7 * 24 * 3600
const MAX_TILES = 600
type Tile = { body: ArrayBuffer; etag: string | null; until: number }
const tiles = new Map<string, Tile>()
const loading = new Map<string, Promise<Tile | null>>()

const refuse = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })

async function load(key: string, url: string, old?: Tile): Promise<Tile | null> {
  try {
    const res = await fetch(url, { headers: { ...osmHeaders(), ...ALLOW_CACHED, ...(old?.etag ? { 'If-None-Match': old.etag } : {}) }, signal: AbortSignal.timeout(10_000), cache: 'no-cache' })
    const seconds = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? WEEK)
    const until = Date.now() + seconds * 1000
    let tile: Tile
    if (res.status === 304 && old) tile = { ...old, until }
    else if (res.ok && res.headers.get('content-type')?.startsWith('image/png')) tile = { body: await res.arrayBuffer(), etag: res.headers.get('etag'), until }
    else return old ?? null
    tiles.delete(key)
    tiles.set(key, tile)
    if (tiles.size > MAX_TILES) tiles.delete(tiles.keys().next().value!)
    return tile
  } catch {
    // Serwer map chwilowo nie odpowiada: lepszy starszy kafelek niż dziura w mapie
    return old ?? null
  }
}

export async function GET(req: Request, { params }: { params: Promise<{ token: string; z: string; x: string; y: string }> }) {
  if (!areaVisible(req.headers)) return refuse(404)
  const p = await params
  const y = /^(\d+)\.png$/.exec(p.y)?.[1]
  const area = readTileToken(p.token, (await getPayloadClient()).secret)
  if (!area || !y || !/^\d+$/.test(p.z) || !/^\d+$/.test(p.x)) return refuse(404)
  const [z, x, row] = [Number(p.z), Number(p.x), Number(y)]
  if (!tileAllowed(z, x, row, area)) return refuse(404)

  const key = `${z}/${x}/${row}`
  let tile: Tile | null | undefined = tiles.get(key)
  if (!tile || tile.until < Date.now()) {
    // Kilka osób ogląda to samo miejsce: jedno zapytanie do OpenStreetMap
    const active = loading.get(key) ?? load(key, tileUrl(z, x, row), tile).finally(() => loading.delete(key))
    loading.set(key, active)
    tile = await active
  }
  if (!tile) return refuse(502)
  const age = Math.max(300, Math.round((tile.until - Date.now()) / 1000))
  return new Response(tile.body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': `public, max-age=${age}, stale-while-revalidate=${WEEK}` } })
}
