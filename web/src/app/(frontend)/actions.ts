'use server'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { DEFAULT_LOCALE, href, isLocale, type Dict, type Locale } from '@/lib/i18n'
import { getCurrentUser, getPayloadClient } from '@/lib/payload'
import { inBackground, sendSafe } from '@/lib/email'
import { passwordChangedEmail, verifyEmail } from '@/lib/notify'
import { VERIFY_TTL_MS, newVerifyToken } from '@/lib/verifyEmail'
import { COUNTRY_CODES } from '@/lib/countries'
import { DEAL_TYPES, DOCUMENT_TYPES, LEGAL_FORMS, PREMISES_TYPES, REPORT_REASONS } from '@/lib/options'
import { MAX_PHOTOS, MIN_DESCRIPTION, MIN_PHOTOS, isValidRegistration } from '@/lib/completeness'
import { isStaffUser } from '@/access/roles'
import { createHash } from 'node:crypto'
import type { Where } from 'payload'
import { buyerPlan, matchListing, type BuyerInput, type BuyerPlan, type MatchReason } from '@/lib/buyerCalc'
import { getRates, toPln } from '@/lib/fx'
import { countryName } from '@/lib/countries'
import { CUISINE_OPTIONS, KIND_OPTIONS } from '@/lib/area/catalog'
import { INDUSTRIES as INDUSTRY_OPTIONS, industryImage } from '@/lib/options'
import { EXPERIENCE, INVOLVEMENT, TIMELINE } from '@/collections/BuyerLeads'
import type { Media } from '@/payload-types'
import { LEGAL_VERSION } from '@/lib/consent'
import { setMarketingConsent } from '@/lib/privacy'
import { safeLocalPath } from '@/lib/safePath'
import { checkSubmission, clientIp, type Verdict } from '@/lib/antispam'
import { requestMeeting, sendMessage, startConversation, type SendResult } from '@/lib/messenger'
import { revalidatePath } from 'next/cache'
import { clientMeta, isLockedError, recordFailedLogin } from '@/lib/loginLog'

/** error: klucz z dict(locale).forms.errors; komunikaty tłumaczy formularz po stronie klienta. */
export type FormState = { ok?: boolean; error?: keyof Dict['forms']['errors'] }

const localeOf = (fd: FormData): Locale => {
  const l = fd.get('locale')
  return isLocale(l) ? l : DEFAULT_LOCALE
}
/** Bezpieczny adres powrotu: tylko ścieżki wewnętrzne. */
const nextPath = (fd: FormData, fallback: string) => safeLocalPath(fd.get('next'), fallback)

/** Ocena antyspamowa zgłoszenia z publicznego formularza (zob. lib/antispam.ts). */
async function botCheck(fd: FormData, form: string, opts: { max?: number; content?: { name?: string; message?: string } } = {}): Promise<Verdict> {
  const ip = clientIp(await headers())
  const { verdict, reason } = checkSubmission(fd, { form, ip, ...opts })
  if (verdict !== 'ok') {
    const payload = await getPayloadClient()
    payload.logger.info(`ANTISPAM ${form}: ${verdict} (${reason}) ip=${ip}`)
  }
  return verdict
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
  let staff = false
  const meta = clientMeta(await headers())
  try {
    const res = await payload.login({ collection: 'users', data: { email: str(fd, 'email'), password: str(fd, 'password') }, context: { loginSource: 'site', loginMeta: meta } })
    if (!res.token) return { error: 'login' }
    await setSession(res.token, res.exp)
    staff = isStaffUser({ ...res.user, collection: 'users' } as never)
  } catch (e) {
    await recordFailedLogin(payload, { email: str(fd, 'email'), locked: isLockedError(e), source: 'site', meta })
    return { error: 'login' }
  }
  // Zespół trafia od razu na pulpit panelu, klienci do „Moje konto” (chyba że logowanie miało inny cel)
  redirect(nextPath(fd, staff ? '/admin' : href(localeOf(fd), '/account')))
}

export async function registerAction(_: FormState, fd: FormData): Promise<FormState> {
  const payload = await getPayloadClient()
  const email = str(fd, 'email')
  const password = str(fd, 'password')
  const role = str(fd, 'role')
  if (password.length < 8) return { error: 'passwordShort' }
  if (fd.get('terms') !== 'on') return { error: 'terms' }
  if ((await botCheck(fd, 'register', { max: 5 })) !== 'ok') return { error: 'botCheck' }
  const marketing = fd.get('marketing') === 'on'
  const now = new Date().toISOString()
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
      context: { publicSignup: true, locale: localeOf(fd) },
      data: {
        email,
        preferredLanguage: localeOf(fd),
        password,
        name: str(fd, 'name'),
        country: str(fd, 'country'),
        roles: [['buyer', 'seller', 'broker'].includes(role) ? (role as 'buyer') : 'buyer'],
        referredBy,
        signupSource: { utmSource: a.utmSource, utmMedium: a.utmMedium, utmCampaign: a.utmCampaign, landingPage: a.landingPage },
        // Dowód akceptacji regulaminu i (opcjonalnej) zgody marketingowej
        consents: { termsVersion: LEGAL_VERSION, termsAcceptedAt: now, marketing, marketingAt: marketing ? now : undefined },
      },
    })
    if (marketing) await setMarketingConsent(payload, { email, granted: true, source: 'register', name: str(fd, 'name') })
    const res = await payload.login({ collection: 'users', data: { email, password }, context: { loginSource: 'register', loginMeta: clientMeta(await headers()) } })
    if (res.token) await setSession(res.token, res.exp)
  } catch (e) {
    const msg = e instanceof Error ? e.message : ''
    return { error: /unique|already|registered/i.test(msg) ? 'exists' : 'register' }
  }
  redirect(nextPath(fd, href(localeOf(fd), '/account')))
}

/**
 * „Nie pamiętasz hasła?”: wysyła link do ustawienia nowego hasła.
 * Zawsze odpowiada tak samo, żeby formularz nie zdradzał, które adresy mają konto.
 */
export async function forgotPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, 'email').toLowerCase()
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: 'inquiryFields' }
  // Limit chroni przed zasypywaniem cudzych skrzynek linkami (odpowiedź zawsze taka sama)
  if ((await botCheck(fd, 'forgot', { max: 5 })) === 'drop') return { ok: true }
  const payload = await getPayloadClient()
  const locale = localeOf(fd)
  // W tle: odpowiedź nie czeka na serwer pocztowy (i nie zdradza czasem, czy konto istnieje)
  inBackground(() =>
    payload
      .forgotPassword({ collection: 'users', data: { email }, overrideAccess: true, context: { locale } })
      .catch((err) => payload.logger.warn({ err }, 'forgotPassword failed')),
  )
  return { ok: true }
}

/** Ustawienie nowego hasła z linku w mailu, potem od razu zalogowanie. */
export async function resetPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const token = str(fd, 'token')
  const password = str(fd, 'password')
  if (password.length < 8) return { error: 'passwordShort' }
  if (!token) return { error: 'resetToken' }
  const payload = await getPayloadClient()
  let staff = false
  try {
    const res = await payload.resetPassword({ collection: 'users', data: { token, password }, overrideAccess: true })
    if (res.token) {
      const decoded = JSON.parse(Buffer.from(res.token.split('.')[1] ?? '', 'base64url').toString() || '{}') as { exp?: number }
      await setSession(res.token, decoded.exp)
    }
    staff = isStaffUser({ ...(res.user as object), collection: 'users' } as never)
    const u = res.user as { id: number; email: string; emailVerified?: boolean | null }
    // Link z maila potwierdza, że skrzynka należy do tej osoby
    if (!u.emailVerified) {
      await payload
        .update({ collection: 'users', id: u.id, data: { emailVerified: true } as never, overrideAccess: true, context: { verifyingEmail: true, skipEmail: true } })
        .catch(() => undefined)
    }
    inBackground(() => sendSafe(payload, { to: u.email, ...passwordChangedEmail(localeOf(fd)) }))
  } catch {
    return { error: 'resetToken' }
  }
  redirect(staff ? '/admin' : href(localeOf(fd), '/account'))
}

/** „Wyślij link ponownie” na koncie: nowy link potwierdzający adres (najwyżej raz na 5 minut). */
export async function resendVerificationAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser()
  if (!user) return { error: 'register' }
  const payload = await getPayloadClient()
  const full = (await payload.findByID({ collection: 'users', id: user.id, depth: 0, overrideAccess: true, showHiddenFields: true })) as {
    email: string
    emailVerified?: boolean | null
    emailVerifyExpires?: string | null
  }
  if (full.emailVerified) return { ok: true }
  const sentAt = full.emailVerifyExpires ? new Date(full.emailVerifyExpires).getTime() - VERIFY_TTL_MS : 0
  if (Date.now() - sentAt < 5 * 60_000) return { error: 'verifyWait' }
  const v = newVerifyToken()
  await payload.update({
    collection: 'users',
    id: user.id,
    data: { emailVerifyHash: v.hash, emailVerifyExpires: v.expires } as never,
    overrideAccess: true,
    context: { verifyingEmail: true, skipEmail: true },
  })
  inBackground(() => sendSafe(payload, { to: full.email, ...verifyEmail(v.token, localeOf(fd)) }))
  return { ok: true }
}

export async function logoutAction(fd: FormData) {
  const c = await cookies()
  c.delete('payload-token')
  c.delete('mi-admin-token')
  redirect(href(localeOf(fd), '/'))
}

export async function inquiryAction(_: FormState, fd: FormData): Promise<FormState> {
  const payload = await getPayloadClient()
  const user = await getCurrentUser()
  const name = str(fd, 'name').slice(0, 200)
  const email = str(fd, 'email')
  const message = str(fd, 'message').slice(0, 5000)
  if (!name || !email || !message) return { error: 'inquiryFields' }
  const verdict = user ? 'ok' : await botCheck(fd, 'inquiry', { content: { name, message } })
  if (verdict === 'drop') return { ok: true }
  const listing = num(fd, 'listing')
  const { landingPage: _l, ...source } = await attribution()
  await payload.create({
    collection: 'inquiries',
    user: user ?? undefined,
    overrideAccess: false,
    // Spam zapisujemy z oznaczeniem, bez e-maili i bez kontaktu w CRM
    context: { locale: localeOf(fd), publicForm: true, spam: verdict === 'spam' },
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
const MAX_PHOTO_BYTES = 8 * 1024 * 1024
/** Ile ogłoszeń może jednocześnie czekać na moderację u jednego konta (poza zespołem). */
const MAX_PENDING = 2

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
  const lastYear = new Date().getFullYear() - 1
  const history = parseHistory(fd)
  const latest = history.find((r) => r.year === lastYear)

  // Minimalne wymagania (te same sprawdza kreator, tu na wypadek obejścia formularza)
  if (!title || !COUNTRY_CODES.includes(country) || !industry || !str(fd, 'city') || !num(fd, 'yearFounded')) return { error: 'listingFields' }
  if (str(fd, 'description').length < MIN_DESCRIPTION) return { error: 'descriptionShort' }
  const priceOnRequest = fd.get('priceOnRequest') === 'on'
  if ((!priceOnRequest && !num(fd, 'askingPrice')) || latest?.revenue === undefined || latest?.profit === undefined || num(fd, 'employees') === undefined) return { error: 'financeFields' }
  if (!pick(fd, 'premisesType', PREMISES_TYPES)) return { error: 'premisesField' }
  const files = fd.getAll('images').filter((f): f is File => typeof f === 'object' && f !== null && 'arrayBuffer' in f && f.size > 0)
  if (files.length > MAX_PHOTOS || files.some((f) => !PHOTO_TYPES.includes(f.type) || f.size > MAX_PHOTO_BYTES)) return { error: 'photos' }
  if (files.length < MIN_PHOTOS) return { error: 'photosMin' }
  if (!str(fd, 'contactPhone') || str(fd, 'contactPhone').replace(/\D/g, '').length < 7) return { error: 'contactFields' }
  const registrationNumber = str(fd, 'registrationNumber')
  if (!isValidRegistration(registrationNumber, country)) return { error: 'registration' }
  if (fd.get('consent') !== 'on') return { error: 'consent' }

  // Limit dla kont: najwyżej MAX_PENDING ogłoszeń w moderacji naraz
  if (!isStaffUser(user)) {
    const { totalDocs } = await payload.count({ collection: 'listings', where: { and: [{ owner: { equals: user.id } }, { status: { equals: 'pending' } }] }, overrideAccess: true })
    if (totalDocs >= MAX_PENDING) return { error: 'tooManyPending' }
  }

  const images: number[] = []
  const hashes: string[] = []
  try {
    for (const f of files) {
      const data = Buffer.from(await f.arrayBuffer())
      const sha256 = createHash('sha256').update(data).digest('hex')
      hashes.push(sha256)
      const doc = await payload.create({
        collection: 'media',
        user,
        overrideAccess: false,
        data: { alt: title, tags: ['listing'], sha256 },
        file: { data, mimetype: f.type, name: f.name, size: f.size },
      })
      images.push(doc.id)
    }
  } catch (err) {
    payload.logger.error({ err }, 'Listing photo upload failed')
    return { error: 'photos' }
  }

  const description = textToRichText(str(fd, 'description'))
  const created = await payload.create({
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
      businessKind: pick<'cafe'>(fd, 'businessKind', KIND_OPTIONS),
      cuisine: industry === 'hospitality' ? pick<'spanish'>(fd, 'cuisine', CUISINE_OPTIONS) : undefined,
      address: str(fd, 'address').slice(0, 200) || undefined,
      locationVisibility: str(fd, 'address') && fd.get('showExact') === 'on' ? 'exact' : 'area',
      askingPrice: num(fd, 'askingPrice'),
      priceOnRequest,
      currency: (str(fd, 'currency') || 'EUR') as 'EUR',
      financialHistory: history,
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
      registrationNumber,
      contactName: user.name || str(fd, 'contactName'),
      contactEmail: user.email,
      contactPhone: str(fd, 'contactPhone'),
      status: 'pending',
    },
  })
  await flagSuspicious(payload, created.id, { hashes, images, title, summary: str(fd, 'summary') }).catch((err) =>
    payload.logger.error({ err }, 'Duplicate check failed'),
  )
  redirect(href(locale, '/account?submitted=1'))
}

/** Zgłoszenie ogłoszenia przez użytkownika (pole „website” to pułapka na boty). */
export async function reportListingAction(_: FormState, fd: FormData): Promise<FormState> {
  const listing = Number(str(fd, 'listing'))
  const reason = pick<'other'>(fd, 'reason', REPORT_REASONS)
  if (!listing || !reason) return { error: 'reportFields' }
  const user = await getCurrentUser()
  if (!user && (await botCheck(fd, 'report', { max: 5, content: { message: str(fd, 'message') } })) !== 'ok') return { ok: true }
  const payload = await getPayloadClient()
  try {
    await payload.create({
      collection: 'reports',
      context: { publicForm: true },
      data: { listing, reason, message: str(fd, 'message').slice(0, 2000), email: user?.email ?? (str(fd, 'email') || undefined) },
      user,
      overrideAccess: false,
    })
  } catch (err) {
    payload.logger.error({ err }, 'Report failed')
    return { error: 'reportFields' }
  }
  return { ok: true }
}

/** Sygnały dla moderatora: te same zdjęcia albo ten sam tytuł/opis co w innym ogłoszeniu. */
async function flagSuspicious(
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  listingId: number,
  { hashes, images, title, summary }: { hashes: string[]; images: number[]; title: string; summary: string },
) {
  const flags: ('duplicate_photos' | 'duplicate_text')[] = []
  if (hashes.length) {
    const sameMedia = await payload.find({ collection: 'media', where: { and: [{ sha256: { in: hashes } }, { id: { not_in: images } }] }, limit: 50, depth: 0, overrideAccess: true })
    if (sameMedia.docs.length) {
      const used = await payload.count({ collection: 'listings', where: { and: [{ images: { in: sameMedia.docs.map((m) => m.id) } }, { id: { not_equals: listingId } }] }, overrideAccess: true })
      if (used.totalDocs) flags.push('duplicate_photos')
    }
  }
  const textMatch: Where[] = [{ title: { equals: title } }]
  if (summary.length >= 40) textMatch.push({ summary: { equals: summary } })
  const sameText = await payload.count({ collection: 'listings', where: { and: [{ or: textMatch }, { id: { not_equals: listingId } }] }, overrideAccess: true })
  if (sameText.totalDocs) flags.push('duplicate_text')
  if (flags.length) await payload.update({ collection: 'listings', id: listingId, data: { flags }, overrideAccess: true, context: { trusted: true } })
}

/** Zapisz / usuń ofertę z zapisanych. Zwraca nowy stan; bez logowania przekierowuje do logowania. */
export async function toggleSavedAction(listingId: number, locale: Locale, returnTo: string): Promise<{ saved: boolean }> {
  const user = await getCurrentUser()
  const back = safeLocalPath(returnTo, href(locale, '/listings'))
  if (!user) redirect(href(locale, `/login?next=${encodeURIComponent(back)}`))
  const payload = await getPayloadClient()
  const current = (user.savedListings ?? []).map((l) => (typeof l === 'object' ? l.id : l))
  const saved = !current.includes(listingId)
  const next = saved ? [...current, listingId] : current.filter((id) => id !== listingId)
  await payload.update({ collection: 'users', id: user.id, data: { savedListings: next }, user, overrideAccess: false })
  return { saved }
}

export type BuyerMatch = {
  id: number
  slug: string
  title: string
  place: string
  image: string
  price: number | null
  profit: number | null
  industry: string
  score: number
  reasons: MatchReason[]
}
export type BuyerResult = { plan: BuyerPlan; currency: string; matches: BuyerMatch[]; total: number }

/** Waluta kalkulatora: złote w polskiej wersji, euro w angielskiej. */
const calcCurrency = (locale: Locale) => (locale === 'pl' ? 'PLN' : 'EUR')

const cleanBuyerInput = (raw: BuyerInput): BuyerInput => ({
  capital: Math.max(0, Math.min(1e9, Number(raw.capital) || 0)),
  financing: Math.max(0, Math.min(0.7, Number(raw.financing) || 0)),
  income: Math.max(0, Math.min(1e7, Number(raw.income) || 0)),
  industries: (raw.industries ?? []).filter((v) => INDUSTRY_OPTIONS.some((o) => o.value === v)).slice(0, 20),
  countries: (raw.countries ?? []).filter((v) => COUNTRY_CODES.includes(v)).slice(0, 20),
  experience: EXPERIENCE.some((o) => o.value === raw.experience) ? raw.experience : 'some',
  involvement: INVOLVEMENT.some((o) => o.value === raw.involvement) ? raw.involvement : 'operator',
})

/** Wylicza budżet i dopasowuje opublikowane oferty (ceny przeliczone po kursie NBP). */
export async function matchBuyerAction(raw: BuyerInput, locale: Locale): Promise<BuyerResult> {
  const input = cleanBuyerInput(raw)
  const plan = buyerPlan(input)
  const currency = calcCurrency(locale)
  const payload = await getPayloadClient()
  const { rates } = await getRates()
  const conv = (v: number | null | undefined, from: string | null | undefined) => {
    if (v == null) return null
    const pln = toPln(v, from || 'EUR', rates)
    if (pln == null) return null
    return currency === 'PLN' ? pln : pln / (rates[currency] ?? 4.3)
  }
  const res = await payload.find({ collection: 'listings', where: { status: { in: ['published', 'under_offer'] } }, limit: 500, depth: 1, locale, overrideAccess: false })
  const scored: BuyerMatch[] = []
  for (const l of res.docs) {
    const price = l.priceOnRequest ? null : conv(l.askingPrice, l.currency)
    const profit = conv(l.annualProfit, l.currency)
    const m = matchListing({ pricePln: price, profitPln: profit, industry: l.industry, country: l.country, handoverWeeks: l.handoverWeeks, verified: l.verified }, input, plan)
    if (!m) continue
    const img = (l.images?.[0] ?? null) as Media | null
    scored.push({
      id: l.id,
      slug: l.slug ?? '',
      title: l.title,
      place: [l.city, countryName(l.country, locale)].filter(Boolean).join(', '),
      image: img && typeof img === 'object' && img.url ? img.sizes?.card?.url || img.url : industryImage(l.industry),
      price: price == null ? null : Math.round(price / 1000) * 1000,
      profit: profit == null ? null : Math.round(profit / 1000) * 1000,
      industry: l.industry,
      score: m.score,
      reasons: m.reasons,
    })
  }
  scored.sort((a, b) => b.score - a.score)
  return { plan, currency, matches: scored.slice(0, 6), total: scored.length }
}

/** Zapis leada z kalkulatora (z wyliczeniami i dopasowanymi ofertami). */
export async function saveBuyerLeadAction(_: FormState, fd: FormData): Promise<FormState> {
  const name = str(fd, 'name').slice(0, 200)
  const email = str(fd, 'email')
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return { error: 'inquiryFields' }
  // Kontakt w sprawie wyniku to odpowiedź na prośbę (art. 6 ust. 1 lit. b RODO); oferty e-mailem tylko za osobną zgodą
  const marketing = fd.get('marketing') === 'on'
  const user = await getCurrentUser()
  if (!user && (await botCheck(fd, 'buyerLead', { content: { name, message: str(fd, 'message') } })) !== 'ok') return { ok: true }
  const locale = localeOf(fd)
  let input: BuyerInput
  try {
    input = cleanBuyerInput(JSON.parse(str(fd, 'input')))
  } catch {
    return { error: 'inquiryFields' }
  }
  const result = await matchBuyerAction(input, locale)
  const rate = calcCurrency(locale) === 'PLN' ? 1 : ((await getRates()).rates.EUR ?? 4.3)
  const pln = (v: number) => Math.round(v * rate)
  const payload = await getPayloadClient()
  await payload.create({
    collection: 'buyer-leads',
    context: { publicForm: true },
    user,
    overrideAccess: false,
    data: {
      name,
      email,
      phone: str(fd, 'phone') || undefined,
      capital: pln(input.capital),
      financingPct: Math.round(input.financing * 100),
      income: pln(input.income),
      maxPrice: pln(result.plan.maxPrice),
      minProfit: pln(result.plan.minProfit),
      industries: input.industries as never,
      countries: input.countries,
      region: str(fd, 'region') || undefined,
      experience: input.experience,
      involvement: input.involvement,
      timeline: pick<'asap'>(fd, 'timeline', TIMELINE),
      relocating: fd.get('relocating') === 'on',
      message: str(fd, 'message').slice(0, 2000) || undefined,
      matches: result.matches.map((m) => m.id),
      locale,
      marketingConsent: marketing,
    },
  })
  if (marketing) await setMarketingConsent(payload, { userId: user?.id, email, granted: true, source: 'calculator', name })
  return { ok: true }
}

// ——— Komunikator kupujący–sprzedający (logika i filtr kontaktów: src/lib/messenger.ts) ———

/** `body` wraca przy błędzie, żeby po zatrzymaniu wiadomości tekst nie znikał z pola (React czyści formularz po akcji). */
export type MessengerState = { ok?: boolean; error?: string; flags?: string[]; sent?: number; body?: string; note?: string }

const toState = (r: SendResult, fd: FormData): MessengerState =>
  r.ok
    ? { ok: true, sent: Date.now() }
    : { error: r.error, flags: 'flags' in r ? r.flags : undefined, sent: Date.now(), body: str(fd, 'body'), note: str(fd, 'note') }

/** Pierwsza wiadomość z ogłoszenia. Po sukcesie przechodzi do rozmowy. */
export async function startConversationAction(_: MessengerState, fd: FormData): Promise<MessengerState> {
  const locale = localeOf(fd)
  const user = await getCurrentUser()
  const listingId = Number(str(fd, 'listing'))
  if (!user) redirect(href(locale, `/login?next=${encodeURIComponent(nextPath(fd, href(locale, '/listings')))}`))
  if (!listingId) return { error: 'notAllowed' }
  const payload = await getPayloadClient()
  const r = await startConversation(payload, user, listingId, str(fd, 'body'))
  if (!r.ok) return toState(r, fd)
  redirect(href(locale, `/messages/${r.conversationId}`))
}

export async function sendMessageAction(_: MessengerState, fd: FormData): Promise<MessengerState> {
  const user = await getCurrentUser()
  const id = Number(str(fd, 'conversation'))
  if (!user || !id) return { error: 'notAllowed' }
  const payload = await getPayloadClient()
  const r = await sendMessage(payload, user, id, str(fd, 'body'))
  if (r.ok) revalidatePath('/messages', 'layout')
  return toState(r, fd)
}

export async function requestMeetingAction(_: MessengerState, fd: FormData): Promise<MessengerState> {
  const user = await getCurrentUser()
  const id = Number(str(fd, 'conversation'))
  if (!user || !id) return { error: 'notAllowed' }
  const payload = await getPayloadClient()
  const r = await requestMeeting(payload, user, id, str(fd, 'note'))
  if (r.ok) revalidatePath('/messages', 'layout')
  return toState(r, fd)
}
