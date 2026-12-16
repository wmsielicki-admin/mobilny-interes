import { randomBytes, randomUUID } from 'node:crypto'
import { getFieldsToSign, jwtSign, type Payload } from 'payload'

import { hasRole, isStaffUser } from '@/access/roles'

/** Ciasteczko z sesją administratora odłożoną na czas podglądu. */
export const ADMIN_TOKEN_COOKIE = 'mi-admin-token'
/** Podgląd trwa maksymalnie 2 godziny. */
export const IMPERSONATION_SECONDS = 60 * 60 * 2
export const DEMO_MEMBER_EMAIL = 'konto-demo@mobilny-interes.com'

type AnyUser = Parameters<typeof isStaffUser>[0]

/** Podgląd jako użytkownik mogą włączyć tylko administratorzy (admin, superadmin). */
export const canImpersonate = (user: AnyUser) => hasRole(user, 'admin')

/** Zwykłe konto demonstracyjne (kupujący i sprzedający) do szybkiego podglądu strony. */
export async function ensureDemoMember(payload: Payload) {
  const found = await payload.find({
    collection: 'users',
    where: { email: { equals: DEMO_MEMBER_EMAIL } },
    limit: 1,
    overrideAccess: true,
  })
  if (found.docs[0]) return found.docs[0]
  return payload.create({
    collection: 'users',
    // Hasło losowe i nigdzie nie zapisane: na to konto wchodzi się wyłącznie podglądem z panelu.
    data: { email: DEMO_MEMBER_EMAIL, password: randomBytes(32).toString('base64url'), name: 'Konto demonstracyjne', roles: ['buyer', 'seller'] },
    overrideAccess: true,
    context: { trusted: true },
  })
}

/** Tworzy krótką sesję (2 h) wybranego użytkownika bez hasła. Tylko dla kont spoza zespołu. */
export async function signInAs(payload: Payload, userId: number | string) {
  const collectionConfig = payload.collections.users.config
  const user = await payload.findByID({ collection: 'users', id: userId, overrideAccess: true, depth: 0, showHiddenFields: true })
  if (!user) throw new Error('Nie znaleziono użytkownika')
  if (isStaffUser({ ...user, collection: 'users' } as AnyUser)) throw new Error('Nie można podglądać kont zespołu')

  let sid: string | undefined
  if (collectionConfig.auth.useSessions) {
    sid = randomUUID()
    const now = new Date()
    const sessions = ((user as { sessions?: { id: string; createdAt: string | Date; expiresAt: string | Date }[] }).sessions ?? []).filter(
      (s) => new Date(s.expiresAt) > now,
    )
    sessions.push({ id: sid, createdAt: now, expiresAt: new Date(now.getTime() + IMPERSONATION_SECONDS * 1000) })
    await payload.db.updateOne({ collection: 'users', id: user.id, data: { sessions }, returning: false })
  }
  const fieldsToSign = getFieldsToSign({
    collectionConfig,
    email: user.email,
    sid,
    user: { ...user, collection: 'users' } as never,
  })
  const { token, exp } = await jwtSign({ fieldsToSign, secret: payload.secret, tokenExpiration: IMPERSONATION_SECONDS })
  return { token, exp, user }
}
