import crypto from 'crypto'
import type { Payload, PayloadRequest } from 'payload'

/**
 * Historia logowań (kolekcja login-events): kto, kiedy, skąd i z jakiego urządzenia,
 * w tym nieudane próby. Zgodnie z RODO zapisujemy tylko tyle, ile trzeba do bezpieczeństwa:
 * - adres IP skrócony (IPv4 bez ostatniego bloku, IPv6 do /48) oraz skrót (HMAC) pełnego adresu,
 *   który pozwala rozpoznać ten sam adres bez przechowywania go wprost,
 * - wpisy starsze niż LOGIN_LOG_RETENTION_DAYS są usuwane automatycznie.
 */
export const LOGIN_LOG_RETENTION_DAYS = 90

export type LoginOutcome = 'success' | 'failed' | 'locked' | 'unknown_email' | 'twofa_ok' | 'twofa_failed'
export type LoginSource = 'panel' | 'site' | 'register' | 'confirm'

export type ClientMeta = {
  ipMasked?: string
  ipHash?: string
  country?: string
  browser?: string
  os?: string
  device?: 'desktop' | 'mobile' | 'tablet' | 'bot' | 'unknown'
  userAgent?: string
}

type HeaderSource = { get(name: string): string | null } | undefined | null

/** Pierwszy adres z nagłówków proxy (Hostinger, Cloudflare) albo nic. */
export function clientIp(h: HeaderSource): string {
  if (!h) return ''
  const fwd = h.get('x-forwarded-for')?.split(',')[0]?.trim()
  const ip = fwd || h.get('cf-connecting-ip') || h.get('x-real-ip') || ''
  return ip.replace(/^::ffff:/, '').trim()
}

/** IPv4: 83.21.104.77 -> 83.21.104.0; IPv6: pierwsze 3 grupy (/48). */
export function maskIp(ip: string): string {
  if (!ip) return ''
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return ip.split('.').slice(0, 3).join('.') + '.0'
  if (ip.includes(':')) {
    const [head] = ip.split('::')
    const groups = ip.includes('::') ? head.split(':').filter(Boolean) : ip.split(':')
    return groups.slice(0, 3).join(':') + '::'
  }
  return ''
}

const hashSecret = () => process.env.PAYLOAD_SECRET || process.env.DATABASE_URL || 'mobilny-interes'

export function hashIp(ip: string): string {
  if (!ip) return ''
  return crypto.createHmac('sha256', `login-log:${hashSecret()}`).update(ip).digest('hex').slice(0, 16)
}

/** Przeglądarka, system i typ urządzenia z nagłówka User-Agent (bez zewnętrznych bibliotek). */
export function parseUserAgent(ua: string): Pick<ClientMeta, 'browser' | 'os' | 'device'> {
  const s = ua || ''
  if (!s) return { device: 'unknown' }
  if (/bot|crawler|spider|curl|wget|python|node-fetch|undici|axios|headless/i.test(s)) {
    return { browser: s.split(/[\s/]/)[0]?.slice(0, 40), os: undefined, device: 'bot' }
  }
  const ver = (re: RegExp) => s.match(re)?.[1]?.split('.')[0]
  let browser: string | undefined
  if (/Edg(e|A|iOS)?\//.test(s)) browser = `Edge ${ver(/Edg(?:e|A|iOS)?\/([\d.]+)/) ?? ''}`
  else if (/OPR\/|Opera/.test(s)) browser = `Opera ${ver(/OPR\/([\d.]+)/) ?? ''}`
  else if (/SamsungBrowser\//.test(s)) browser = `Samsung Internet ${ver(/SamsungBrowser\/([\d.]+)/) ?? ''}`
  else if (/Firefox\/|FxiOS\//.test(s)) browser = `Firefox ${ver(/(?:Firefox|FxiOS)\/([\d.]+)/) ?? ''}`
  else if (/CriOS\//.test(s)) browser = `Chrome ${ver(/CriOS\/([\d.]+)/) ?? ''}`
  else if (/Chrome\//.test(s)) browser = `Chrome ${ver(/Chrome\/([\d.]+)/) ?? ''}`
  else if (/Safari\//.test(s)) browser = `Safari ${ver(/Version\/([\d.]+)/) ?? ''}`
  browser = browser?.trim()

  let os: string | undefined
  if (/iPad/.test(s)) os = 'iPadOS'
  else if (/iPhone|iPod/.test(s)) os = `iOS ${(s.match(/OS (\d+)[_\d]*/)?.[1]) ?? ''}`.trim()
  else if (/Android/.test(s)) os = `Android ${s.match(/Android ([\d]+)/)?.[1] ?? ''}`.trim()
  else if (/Windows NT/.test(s)) os = 'Windows'
  else if (/Mac OS X|Macintosh/.test(s)) os = 'macOS'
  else if (/CrOS/.test(s)) os = 'ChromeOS'
  else if (/Linux/.test(s)) os = 'Linux'

  let device: ClientMeta['device'] = 'desktop'
  if (/iPad|Tablet/.test(s) || (/Android/.test(s) && !/Mobile/.test(s))) device = 'tablet'
  else if (/Mobi|iPhone|iPod|Android/.test(s)) device = 'mobile'
  return { browser, os, device }
}

/** Dane klienta z nagłówków żądania (REST w panelu albo next/headers w akcjach strony). */
export function clientMeta(h: HeaderSource): ClientMeta {
  const ip = clientIp(h)
  const ua = (h?.get('user-agent') ?? '').slice(0, 400)
  const country = (h?.get('cf-ipcountry') || h?.get('x-vercel-ip-country') || h?.get('x-country-code') || '').toUpperCase().slice(0, 2)
  return { ipMasked: maskIp(ip), ipHash: hashIp(ip), country: /^[A-Z]{2}$/.test(country) && country !== 'XX' ? country : undefined, userAgent: ua, ...parseUserAgent(ua) }
}

type RecordInput = {
  outcome: LoginOutcome
  source: LoginSource
  email?: string | null
  userId?: number | string | null
  meta?: ClientMeta
}

let lastPurge = 0
const PURGE_EVERY_MS = 6 * 60 * 60 * 1000

/** Usuwa wpisy starsze niż okres przechowywania. */
export async function purgeOldLoginEvents(payload: Payload): Promise<void> {
  lastPurge = Date.now()
  const cutoff = new Date(Date.now() - LOGIN_LOG_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString()
  await payload.delete({ collection: 'login-events', where: { createdAt: { less_than: cutoff } }, overrideAccess: true })
}

/**
 * Zapisuje zdarzenie logowania. Nigdy nie przerywa logowania: błędy trafiają tylko do logów.
 * Oznacza „nowe urządzenie”, gdy udane logowanie tego konta nie miało jeszcze takiej
 * przeglądarki, systemu i adresu (w okresie przechowywania).
 */
export async function recordLogin(payload: Payload, input: RecordInput): Promise<void> {
  try {
    const meta = input.meta ?? {}
    const userId = input.userId != null && input.userId !== '' ? Number(input.userId) : undefined
    let newDevice = false
    if (input.outcome === 'success' && userId) {
      const seen = await payload.count({
        collection: 'login-events',
        overrideAccess: true,
        where: {
          and: [
            { user: { equals: userId } },
            { outcome: { equals: 'success' } },
            { browser: { equals: meta.browser ?? '' } },
            { os: { equals: meta.os ?? '' } },
            { ipHash: { equals: meta.ipHash ?? '' } },
          ],
        },
      })
      // Pierwsze w ogóle logowanie konta nie jest „nowym urządzeniem”
      if (seen.totalDocs === 0) {
        const any = await payload.count({ collection: 'login-events', overrideAccess: true, where: { and: [{ user: { equals: userId } }, { outcome: { equals: 'success' } }] } })
        newDevice = any.totalDocs > 0
      }
    }
    await payload.create({
      collection: 'login-events',
      overrideAccess: true,
      data: {
        outcome: input.outcome,
        source: input.source,
        email: (input.email ?? '').toString().trim().toLowerCase().slice(0, 200) || undefined,
        user: userId,
        ipMasked: meta.ipMasked || undefined,
        ipHash: meta.ipHash || '',
        country: meta.country,
        browser: meta.browser ?? '',
        os: meta.os ?? '',
        device: meta.device ?? 'unknown',
        userAgent: meta.userAgent || undefined,
        newDevice,
      },
    })
    if (Date.now() - lastPurge > PURGE_EVERY_MS) await purgeOldLoginEvents(payload)
  } catch (err) {
    payload.logger.error({ err }, 'Login log write failed')
  }
}

/** Dane klienta zapisane przez akcję strony w context (lokalne API nie ma nagłówków). */
export const metaFromReq = (req: PayloadRequest): ClientMeta => {
  const fromContext = (req.context as { loginMeta?: ClientMeta } | undefined)?.loginMeta
  return fromContext ?? clientMeta(req.headers)
}

/** Nieudane logowanie: rozróżnia nieznany adres, złe hasło i zablokowane konto. */
export async function recordFailedLogin(
  payload: Payload,
  args: { email: string; locked?: boolean; source: LoginSource; meta?: ClientMeta },
): Promise<void> {
  const email = (args.email ?? '').trim().toLowerCase()
  let userId: number | undefined
  if (email) {
    const found = await payload
      .find({ collection: 'users', where: { email: { equals: email } }, limit: 1, depth: 0, overrideAccess: true, select: { email: true } })
      .catch(() => null)
    userId = found?.docs[0]?.id as number | undefined
  }
  await recordLogin(payload, { outcome: args.locked ? 'locked' : userId ? 'failed' : 'unknown_email', source: args.source, email, userId, meta: args.meta })
}

export const isLockedError = (e: unknown) => (e as { name?: string } | null)?.name === 'LockedAuth'
