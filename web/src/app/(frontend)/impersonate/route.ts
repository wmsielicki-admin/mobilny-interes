import { headers as getHeaders } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

import { ADMIN_TOKEN_COOKIE, IMPERSONATION_SECONDS, canImpersonate, ensureDemoMember, signInAs } from '@/lib/impersonate'
import { getPayloadClient } from '@/lib/payload'
import config from '@payload-config'

/** Żądanie musi przyjść z naszej strony (ochrona przed CSRF): ten sam host albo adres z listy domen witryny. */
const sameOrigin = async (req: NextRequest) => {
  const origin = req.headers.get('origin')
  if (!origin) return false
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  try {
    if (host && new URL(origin).host === host) return true
  } catch {
    return false
  }
  const allowed = (await config).csrf ?? []
  return allowed.includes(origin)
}

const back = (req: NextRequest, error: string) =>
  NextResponse.redirect(new URL(`/admin?podglad=${encodeURIComponent(error)}`, req.url), 303)

/**
 * „Zobacz jako użytkownik”: administrator wchodzi na stronę jako zwykły użytkownik (bez hasła i weryfikacji).
 * Jego własna sesja jest odkładana i wraca po kliknięciu „Wróć do panelu”.
 */
export async function POST(req: NextRequest) {
  if (!(await sameOrigin(req))) return new NextResponse('Forbidden', { status: 403 })
  const payload = await getPayloadClient()
  const { user: admin } = await payload.auth({ headers: await getHeaders() })
  if (!admin || !canImpersonate(admin)) return new NextResponse('Forbidden', { status: 403 })

  const adminToken = req.cookies.get('payload-token')?.value
  if (!adminToken) return new NextResponse('Forbidden', { status: 403 })

  const form = await req.formData()
  const requested = String(form.get('user') ?? 'demo')

  try {
    const targetId = requested === 'demo' ? (await ensureDemoMember(payload)).id : requested
    const { token, exp, user } = await signInAs(payload, targetId)
    payload.logger.info(`IMPERSONATION START: ${admin.email} (id ${admin.id}) -> ${user.email} (id ${user.id})`)

    const res = NextResponse.redirect(new URL('/account', req.url), 303)
    const secure = process.env.NODE_ENV === 'production'
    // Sesja admina czeka obok (nie dłużej niż podgląd), a w głównym ciasteczku jest sesja użytkownika.
    res.cookies.set(ADMIN_TOKEN_COOKIE, adminToken, { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: IMPERSONATION_SECONDS })
    res.cookies.set('payload-token', token, { httpOnly: true, sameSite: 'lax', secure, path: '/', expires: new Date(exp * 1000) })
    return res
  } catch (e) {
    payload.logger.warn(`IMPERSONATION REFUSED: ${admin.email} -> ${requested}: ${(e as Error).message}`)
    return back(req, 'odmowa')
  }
}
