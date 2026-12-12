'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

import { DEFAULT_LOCALE, href, isLocale, type Dict, type Locale } from '@/lib/i18n'
import { getCurrentUser, getPayloadClient } from '@/lib/payload'

/** error: klucz z dict(locale).forms.errors; komunikaty tłumaczy formularz po stronie klienta. */
export type FormState = { ok?: boolean; error?: keyof Dict['forms']['errors'] }

const localeOf = (fd: FormData): Locale => {
  const l = fd.get('locale')
  return isLocale(l) ? l : DEFAULT_LOCALE
}
/** Bezpieczny adres powrotu: tylko ścieżki wewnętrzne. */
const nextPath = (fd: FormData, fallback: string) => {
  const n = fd.get('next')
  return typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : fallback
}

const str = (fd: FormData, key: string) => {
  const v = fd.get(key)
  return typeof v === 'string' ? v.trim() : ''
}
const num = (fd: FormData, key: string) => {
  const v = str(fd, key).replace(/[\s,]/g, '')
  return v ? Number(v) : undefined
}

async function attribution() {
  const c = await cookies()
  return {
    utmSource: c.get('mi_utm_source')?.value,
    utmMedium: c.get('mi_utm_medium')?.value,
    utmCampaign: c.get('mi_utm_campaign')?.value,
    ref: c.get('mi_ref')?.value,
    landingPage: c.get('mi_landing')?.value,
  }
}

async function setSession(token: string, exp?: number) {
  const c = await cookies()
  c.set('payload-token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: exp ? new Date(exp * 1000) : undefined,
  })
}

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const payload = await getPayloadClient()
  try {
    const res = await payload.login({ collection: 'users', data: { email: str(fd, 'email'), password: str(fd, 'password') } })
    if (!res.token) return { error: 'login' }
    await setSession(res.token, res.exp)
  } catch {
    return { error: 'login' }
  }
  redirect(nextPath(fd, href(localeOf(fd), '/account')))
}

export async function registerAction(_: FormState, fd: FormData): Promise<FormState> {
  const payload = await getPayloadClient()
  const email = str(fd, 'email')
  const password = str(fd, 'password')
  const role = str(fd, 'role')
  if (password.length < 8) return { error: 'passwordShort' }
  const a = await attribution()
  let referredBy: number | undefined
  if (a.ref) {
    const r = await payload.find({ collection: 'users', where: { referralCode: { equals: a.ref } }, limit: 1, overrideAccess: true, depth: 0 })
    referredBy = r.docs[0]?.id
  }
  try {
    await payload.create({
      collection: 'users',
      overrideAccess: true,
      data: {
        email,
        password,
        name: str(fd, 'name'),
        country: str(fd, 'country'),
        roles: [['buyer', 'seller', 'broker'].includes(role) ? (role as 'buyer') : 'buyer'],
        referredBy,
        signupSource: { utmSource: a.utmSource, utmMedium: a.utmMedium, utmCampaign: a.utmCampaign, landingPage: a.landingPage },
      },
    })
    const res = await payload.login({ collection: 'users', data: { email, password } })
    if (res.token) await setSession(res.token, res.exp)
  } catch (e) {
    const msg = e instanceof Error ? e.message : ''
    return { error: /unique|already|registered/i.test(msg) ? 'exists' : 'register' }
  }
  redirect(nextPath(fd, href(localeOf(fd), '/account')))
}

export async function logoutAction(fd: FormData) {
  const c = await cookies()
  c.delete('payload-token')
  redirect(href(localeOf(fd), '/'))
}

export async function inquiryAction(_: FormState, fd: FormData): Promise<FormState> {
  const payload = await getPayloadClient()
  const user = await getCurrentUser()
  if (str(fd, 'website')) return { ok: true } // honeypot
  const name = str(fd, 'name')
  const email = str(fd, 'email')
  const message = str(fd, 'message')
  if (!name || !email || !message) return { error: 'inquiryFields' }
  const listing = num(fd, 'listing')
  const { landingPage: _l, ...source } = await attribution()
  await payload.create({
    collection: 'inquiries',
    user: user ?? undefined,
    overrideAccess: false,
    data: {
      type: (str(fd, 'type') || (listing ? 'listing' : 'general')) as 'listing',
      listing,
      name,
      email,
      phone: str(fd, 'phone'),
      message,
      source,
    },
  })
  return { ok: true }
}

export async function createListingAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser()
  const locale = localeOf(fd)
  if (!user) redirect(href(locale, `/login?next=${href(locale, '/sell')}`))
  const payload = await getPayloadClient()
  const title = str(fd, 'title')
  const country = str(fd, 'country')
  const industry = str(fd, 'industry')
  if (!title || !country || !industry) return { error: 'listingFields' }
  await payload.create({
    collection: 'listings',
    user,
    overrideAccess: false,
    data: {
      title,
      summary: str(fd, 'summary'),
      industry: industry as 'other',
      country,
      city: str(fd, 'city'),
      askingPrice: num(fd, 'askingPrice'),
      currency: (str(fd, 'currency') || 'EUR') as 'EUR',
      annualRevenue: num(fd, 'annualRevenue'),
      annualProfit: num(fd, 'annualProfit'),
      employees: num(fd, 'employees'),
      yearFounded: num(fd, 'yearFounded'),
      reasonForSale: (str(fd, 'reasonForSale') || undefined) as 'other',
      visaEligible: fd.get('visaEligible') === 'on',
      contactName: user.name || str(fd, 'contactName'),
      contactEmail: user.email,
      contactPhone: str(fd, 'contactPhone'),
      status: 'pending',
    },
  })
  redirect(href(locale, '/account?submitted=1'))
}
