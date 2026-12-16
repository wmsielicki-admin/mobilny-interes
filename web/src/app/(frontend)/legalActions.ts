'use server'

import { refresh } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { isStaffUser } from '@/access/roles'
import { ATTRIBUTION_COOKIES, ATTRIBUTION_MAX_AGE, CONSENT_COOKIE, CONSENT_MAX_AGE, attributionFromParams, isConsentChoice, type ConsentChoice } from '@/lib/consent'
import { DEFAULT_LOCALE, href, isLocale, stripLocale, type Locale } from '@/lib/i18n'
import { ADMIN_TOKEN_COOKIE } from '@/lib/impersonate'
import { verifyUnsubscribeToken } from '@/lib/legal'
import { getCurrentUser, getPayloadClient } from '@/lib/payload'
import { deleteUserData, setMarketingConsent } from '@/lib/privacy'
import { clientMeta, isLockedError, recordFailedLogin } from '@/lib/loginLog'

/**
 * Zapis decyzji o cookies. Przy zgodzie zapisujemy atrybucję z bieżącego adresu (utm_*, ref),
 * której proxy nie mogło zapisać przed zgodą. Przy odmowie usuwamy cookies atrybucji.
 */
export async function setConsentAction(choice: ConsentChoice, search: string, pathname: string) {
  if (!isConsentChoice(choice)) return
  const c = await cookies()
  const secure = process.env.NODE_ENV === 'production'
  c.set(CONSENT_COOKIE, choice, { maxAge: CONSENT_MAX_AGE, path: '/', sameSite: 'lax', secure })
  if (choice === 'all') {
    const values = attributionFromParams(new URLSearchParams(String(search).slice(0, 2000)), String(pathname).slice(0, 200))
    for (const [name, value] of Object.entries(values)) c.set(name, value, { maxAge: ATTRIBUTION_MAX_AGE, path: '/', sameSite: 'lax', secure })
  } else {
    for (const name of ATTRIBUTION_COOKIES) c.delete(name)
  }
}

export type PrivacyState = { error?: 'password' | 'confirm' | 'failed' | 'staff' }

const localeOf = (fd: FormData): Locale => {
  const l = fd.get('locale')
  return isLocale(l) ? l : DEFAULT_LOCALE
}

/** Włącza lub wyłącza e-maile marketingowe z poziomu „Mojego konta”. */
export async function toggleMarketingAction(fd: FormData) {
  const locale = localeOf(fd)
  const user = await getCurrentUser()
  if (!user) redirect(href(locale, '/login'))
  // Zgodę wyraża tylko sam użytkownik, nigdy administrator w trybie podglądu
  if ((await cookies()).get(ADMIN_TOKEN_COOKIE)?.value) return
  const payload = await getPayloadClient()
  await setMarketingConsent(payload, { userId: user.id, email: user.email, granted: fd.get('value') === 'on', source: 'account' })
  refresh()
}

/** Usunięcie konta (art. 17 RODO): wymaga hasła i potwierdzenia. Konta zespołu usuwa administrator. */
export async function deleteAccountAction(_: PrivacyState, fd: FormData): Promise<PrivacyState> {
  const locale = localeOf(fd)
  const user = await getCurrentUser()
  if (!user) redirect(href(locale, '/login'))
  if (isStaffUser(user) || (await cookies()).get(ADMIN_TOKEN_COOKIE)?.value) return { error: 'staff' }
  if (fd.get('confirm') !== 'on') return { error: 'confirm' }
  const payload = await getPayloadClient()
  const meta = clientMeta(await headers())
  try {
    await payload.login({ collection: 'users', data: { email: user.email, password: String(fd.get('password') ?? '') }, context: { loginSource: 'confirm', loginMeta: meta } })
  } catch (e) {
    await recordFailedLogin(payload, { email: user.email, locked: isLockedError(e), source: 'confirm', meta })
    return { error: 'password' }
  }
  try {
    await deleteUserData(payload, user.id)
  } catch (err) {
    payload.logger.error({ err }, 'Account deletion failed')
    return { error: 'failed' }
  }
  const c = await cookies()
  c.delete('payload-token')
  redirect(href(locale, '/?deleted=1'))
}

/** Wypis z e-maili marketingowych z linku w wiadomości (bez logowania, link podpisany). */
export async function unsubscribeAction(fd: FormData) {
  const id = Number(fd.get('c'))
  const token = String(fd.get('t') ?? '')
  const path = String(fd.get('path') ?? '/unsubscribe')
  const { locale } = stripLocale(path)
  const payload = await getPayloadClient()
  const contact = id ? await payload.findByID({ collection: 'contacts', id, overrideAccess: true, depth: 0 }).catch(() => null) : null
  if (!contact?.email || !verifyUnsubscribeToken(id, contact.email, token)) redirect(href(locale, '/unsubscribe?status=invalid'))
  await setMarketingConsent(payload, { email: contact.email, granted: false, source: 'unsubscribe_link' })
  redirect(href(locale, '/unsubscribe?status=done'))
}
