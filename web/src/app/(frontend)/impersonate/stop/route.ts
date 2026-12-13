import { NextResponse, type NextRequest } from 'next/server'

import { ADMIN_TOKEN_COOKIE } from '@/lib/impersonate'
import { getPayloadClient } from '@/lib/payload'

/** Kończy podgląd: przywraca sesję administratora i wraca do panelu. */
export async function POST(req: NextRequest) {
  const adminToken = req.cookies.get(ADMIN_TOKEN_COOKIE)?.value
  const res = NextResponse.redirect(new URL(adminToken ? '/admin' : '/', req.url), 303)
  const secure = process.env.NODE_ENV === 'production'
  if (adminToken) {
    res.cookies.set('payload-token', adminToken, { httpOnly: true, sameSite: 'lax', secure, path: '/' })
    const payload = await getPayloadClient()
    payload.logger.info('IMPERSONATION END: powrót do panelu')
  } else {
    res.cookies.delete('payload-token')
  }
  res.cookies.delete(ADMIN_TOKEN_COOKIE)
  return res
}
