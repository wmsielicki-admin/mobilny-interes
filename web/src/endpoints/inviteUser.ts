import crypto from 'node:crypto'
import type { Endpoint } from 'payload'

import { ROLES, STAFF_ROLES, hasRole, isSuperAdmin, type Role } from '../access/roles'
import { sendSafe } from '../lib/email'
import { inviteEmail } from '../lib/notify'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Zaproszenie do zespołu samym adresem e-mail.
 * Tworzy konto z losowym hasłem (nikt go nie zna) i zwraca jednorazowy link (24 h),
 * pod którym zaproszona osoba sama ustawia hasło. Link idzie e-mailem (gdy wysyłka jest
 * skonfigurowana) i wraca też do panelu, żeby administrator mógł go przekazać inną drogą.
 */
export const inviteUser: Endpoint = {
  path: '/invite',
  method: 'post',
  handler: async (req) => {
    if (!hasRole(req.user, 'admin')) return Response.json({ error: 'Tylko administrator może zapraszać.' }, { status: 403 })
    const body = (await req.json?.()) as { email?: string; name?: string; role?: string } | undefined
    const email = String(body?.email ?? '').trim().toLowerCase()
    const name = String(body?.name ?? '').trim().slice(0, 120)
    const role = String(body?.role ?? '') as Role
    if (!EMAIL.test(email)) return Response.json({ error: 'Podaj poprawny adres e-mail.' }, { status: 400 })
    if (!ROLES.some((r) => r.value === role) || !STAFF_ROLES.includes(role))
      return Response.json({ error: 'Wybierz rolę w zespole.' }, { status: 400 })
    if (role === 'superadmin' && !isSuperAdmin(req.user))
      return Response.json({ error: 'Rolę superadministratora może nadać tylko superadministrator.' }, { status: 403 })

    const { payload } = req
    const existing = await payload.find({ collection: 'users', where: { email: { equals: email } }, limit: 1, overrideAccess: true, depth: 0 })
    if (existing.docs[0]) {
      return Response.json(
        { error: 'To konto już istnieje. Otwórz je na liście użytkowników i nadaj rolę w polu „Role”.' },
        { status: 409 },
      )
    }

    await payload.create({
      collection: 'users',
      data: {
        email,
        name: name || undefined,
        roles: role === 'superadmin' ? ['superadmin', 'admin'] : [role],
        password: crypto.randomBytes(32).toString('base64url'),
      },
      req,
      overrideAccess: true,
      context: { trusted: true },
    })
    const token = await payload.forgotPassword({ collection: 'users', data: { email }, disableEmail: true, overrideAccess: true, req })

    const origin = req.headers.get('origin') || (process.env.NEXT_PUBLIC_SERVER_URL ?? '')
    const link = `${origin.replace(/\/$/, '')}/admin/reset/${token}`
    payload.logger.info(`INVITE: ${req.user?.email} zaprosił ${email} (rola: ${role})`)
    const roleLabel = ROLES.find((r) => r.value === role)?.label.pl ?? role
    const inviter = (req.user as { name?: string | null; email?: string } | null) ?? null
    const sent = await sendSafe(payload, { to: email, ...inviteEmail(link, roleLabel, inviter?.name || inviter?.email) })
    return Response.json({ email, role, link, sent })
  },
}
