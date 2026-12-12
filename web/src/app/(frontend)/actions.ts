'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

import { DEFAULT_LOCALE, href, isLocale, type Dict, type Locale } from '@/lib/i18n'
import { getCurrentUser, getPayloadClient } from '@/lib/payload'
import { COUNTRY_CODES } from '@/lib/countries'
import { DEAL_TYPES, DOCUMENT_TYPES, LEGAL_FORMS, PREMISES_TYPES } from '@/lib/options'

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
/** Liczby całkowite wpisane po ludzku: „1 200 000”, „1.200.000”, „1,200,000 €”. */
const num = (fd: FormData, key: string) => {
  const raw = str(fd, key)
  const v = raw.replace(/[^0-9]/g, '')
  if (!v) return undefined
  const n = Number(v)
  return raw.trim().startsWith('-') ? -n : n
}

/** Wartość z listy dozwolonych opcji albo nic. */
const pick = <T extends string>(fd: FormData, key: string, options: { value: string }[]) => {
  const v = str(fd, key)
  return (options.some((o) => o.value === v) ? v : undefined) as T | undefined
}

/** Wyniki z kreatora (pola rev_RRRR / prof_RRRR), od najnowszego roku, tylko lata z danymi. */
const parseHistory = (fd: FormData) => {
  const years = new Set<number>()
  for (const key of fd.keys()) {
    const m = /^(?:rev|prof)_(\d{4})$/.exec(key)
    if (m) years.add(Number(m[1]))
  }
  return [...years]
    .sort((a, b) => b - a)
    .map((year) => ({ year, revenue: num(fd, `rev_${year}`), profit: num(fd, `prof_${year}`) }))
    .filter((r) => r.revenue !== undefined || r.profit !== undefined)
    .slice(0, 5)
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
      // Rejestracja ze strony nigdy nie daje ról zespołu, nawet gdy to pierwsze konto w bazie
      context: { publicSignup: true },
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

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PHOTOS = 6
const MAX_PHOTO_BYTES = 8 * 1024 * 1024

/** Zwykły tekst z formularza jako akapity edytora Lexical (pole description). */
function textToRichText(text: string) {
  const paragraphs = text.split(/\n{2,}|\r\n\r\n/).map((p) => p.trim()).filter(Boolean)
  if (!paragraphs.length) return undefined
  return {
    root: {
      type: 'root', format: '' as const, indent: 0, version: 1, direction: 'ltr' as const,
      children: paragraphs.map((p) => ({
        type: 'paragraph', format: '' as const, indent: 0, version: 1, direction: 'ltr' as const, textFormat: 0, textStyle: '',
        children: [{ type: 'text', text: p.replace(/\s*\n\s*/g, ' '), format: 0, style: '', mode: 'normal', detail: 0, version: 1 }],
      })),
    },
  }
}

export async function createListingAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser()
  const locale = localeOf(fd)
  if (!user) redirect(href(locale, `/login?next=${href(locale, '/sell')}`))
  const payload = await getPayloadClient()
  const title = str(fd, 'title')
  const country = str(fd, 'country')
  const industry = str(fd, 'industry')
  if (!title || !COUNTRY_CODES.includes(country) || !industry) return { error: 'listingFields' }
  if (fd.get('consent') !== 'on') return { error: 'consent' }

  const files = fd.getAll('images').filter((f): f is File => typeof f === 'object' && f !== null && 'arrayBuffer' in f && f.size > 0)
  if (files.length > MAX_PHOTOS || files.some((f) => !PHOTO_TYPES.includes(f.type) || f.size > MAX_PHOTO_BYTES)) return { error: 'photos' }

  const images: number[] = []
  try {
    for (const f of files) {
      const doc = await payload.create({
        collection: 'media',
        user,
        overrideAccess: false,
        data: { alt: title, tags: ['listing'] },
        file: { data: Buffer.from(await f.arrayBuffer()), mimetype: f.type, name: f.name, size: f.size },
      })
      images.push(doc.id)
    }
  } catch (err) {
    payload.logger.error({ err }, 'Listing photo upload failed')
    return { error: 'photos' }
  }

  const description = textToRichText(str(fd, 'description'))
  await payload.create({
    collection: 'listings',
    user,
    overrideAccess: false,
    locale,
    data: {
      title,
      summary: str(fd, 'summary'),
      description: description as never,
      images,
      industry: industry as 'other',
      country: country as 'PL',
      city: str(fd, 'city'),
      askingPrice: num(fd, 'askingPrice'),
      priceOnRequest: fd.get('priceOnRequest') === 'on',
      currency: (str(fd, 'currency') || 'EUR') as 'EUR',
      annualRevenue: num(fd, 'annualRevenue'),
      annualProfit: num(fd, 'annualProfit'),
      financialHistory: parseHistory(fd),
      legalForm: pick<'sole'>(fd, 'legalForm', LEGAL_FORMS),
      dealType: pick<'open'>(fd, 'dealType', DEAL_TYPES),
      rentMonthly: num(fd, 'rentMonthly'),
      utilitiesMonthly: num(fd, 'utilitiesMonthly'),
      otherCostsMonthly: num(fd, 'otherCostsMonthly'),
      premisesType: pick<'leased'>(fd, 'premisesType', PREMISES_TYPES),
      premisesArea: num(fd, 'premisesArea'),
      leaseUntil: /^\d{4}-\d{2}$/.test(str(fd, 'leaseUntil')) && str(fd, 'premisesType') === 'leased' ? `${str(fd, 'leaseUntil')}-01T00:00:00.000Z` : undefined,
      equipment: str(fd, 'equipment'),
      customerBase: str(fd, 'customerBase'),
      handoverWeeks: num(fd, 'handoverWeeks'),
      documents: fd.getAll('documents').filter((d): d is string => typeof d === 'string' && DOCUMENT_TYPES.some((o) => o.value === d)) as never,
      employees: num(fd, 'employees'),
      employeeCostsMonthly: num(fd, 'employeeCostsMonthly'),
      yearFounded: num(fd, 'yearFounded'),
      reasonForSale: (str(fd, 'reasonForSale') || undefined) as 'other',
      includesRealEstate: fd.get('includesRealEstate') === 'on',
      visaEligible: fd.get('visaEligible') === 'on',
      handoverSupport: str(fd, 'handoverSupport'),
      businessName: str(fd, 'businessName'),
      contactName: user.name || str(fd, 'contactName'),
      contactEmail: user.email,
      contactPhone: str(fd, 'contactPhone'),
      status: 'pending',
    },
  })
  redirect(href(locale, '/account?submitted=1'))
}

/** Zapisz / usuń ofertę z zapisanych. Zwraca nowy stan; bez logowania przekierowuje do logowania. */
export async function toggleSavedAction(listingId: number, locale: Locale, returnTo: string): Promise<{ saved: boolean }> {
  const user = await getCurrentUser()
  const back = returnTo.startsWith('/') && !returnTo.startsWith('//') ? returnTo : href(locale, '/listings')
  if (!user) redirect(href(locale, `/login?next=${encodeURIComponent(back)}`))
  const payload = await getPayloadClient()
  const current = (user.savedListings ?? []).map((l) => (typeof l === 'object' ? l.id : l))
  const saved = !current.includes(listingId)
  const next = saved ? [...current, listingId] : current.filter((id) => id !== listingId)
  await payload.update({ collection: 'users', id: user.id, data: { savedListings: next }, user, overrideAccess: false })
  return { saved }
}
