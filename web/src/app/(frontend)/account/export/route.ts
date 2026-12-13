import { getCurrentUser, getPayloadClient } from '@/lib/payload'
import { exportUserData } from '@/lib/privacy'

export const dynamic = 'force-dynamic'

/** Eksport danych zalogowanego użytkownika (art. 15 i 20 RODO) jako plik JSON. */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return new Response('Unauthorized', { status: 401 })
  const payload = await getPayloadClient()
  const data = await exportUserData(payload, user.id)
  const date = new Date().toISOString().slice(0, 10)
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="mobilny-interes-dane-${date}.json"`,
      'Cache-Control': 'no-store',
    },
  })
}
