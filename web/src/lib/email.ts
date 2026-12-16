import { nodemailerAdapter } from '@payloadcms/email-nodemailer'
import type { EmailAdapter, Payload } from 'payload'

/**
 * Wysyłka e-maili przez SMTP. Działa z każdym dostawcą, który daje dane SMTP:
 *
 * - Resend: wystarczy RESEND_API_KEY (serwer smtp.resend.com, użytkownik „resend”).
 * - Skrzynka Hostingera lub inny serwer: SMTP_HOST, SMTP_PORT (465 lub 587), SMTP_USER, SMTP_PASS.
 *
 * EMAIL_FROM: nadawca, np. „Mobilny Interes <powiadomienia@mobilny-interes.com>”.
 * EMAIL_OVERRIDE_TO: wszystkie maile idą na ten adres (do testów).
 * Bez tych zmiennych serwer nie wysyła maili, tylko zapisuje je w logach.
 */
export type SmtpSettings = { host: string; port: number; user: string; pass: string }

export function smtpSettings(env: NodeJS.ProcessEnv = process.env): SmtpSettings | null {
  const resendKey = env.RESEND_API_KEY?.trim()
  if (resendKey) return { host: 'smtp.resend.com', port: 465, user: 'resend', pass: resendKey }
  const host = env.SMTP_HOST?.trim()
  const user = env.SMTP_USER?.trim()
  const pass = env.SMTP_PASS?.trim()
  if (!host || !user || !pass) return null
  return { host, port: Number(env.SMTP_PORT || 465), user, pass }
}

export function emailEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return smtpSettings(env) !== null
}

/** „Nazwa <adres>” => { name, address }. Domyślnie powiadomienia@mobilny-interes.com. */
export function fromAddress(env: NodeJS.ProcessEnv = process.env): { name: string; address: string } {
  const raw = env.EMAIL_FROM?.trim() || ''
  const m = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/)
  if (m) return { name: m[1].trim() || 'Mobilny Interes', address: m[2].trim() }
  if (/^\S+@\S+$/.test(raw)) return { name: 'Mobilny Interes', address: raw }
  const smtp = smtpSettings(env)
  // Przy skrzynce SMTP nadawcą musi być ta sama skrzynka
  const address = smtp && smtp.user.includes('@') ? smtp.user : 'powiadomienia@mobilny-interes.com'
  return { name: 'Mobilny Interes', address }
}

export function emailAdapter(env: NodeJS.ProcessEnv = process.env): Promise<EmailAdapter> | undefined {
  const smtp = smtpSettings(env)
  if (!smtp) return undefined
  const from = fromAddress(env)
  return nodemailerAdapter({
    defaultFromAddress: from.address,
    defaultFromName: from.name,
    overrideRecipientAddress: env.EMAIL_OVERRIDE_TO?.trim() || undefined,
    // Nie sprawdzamy połączenia przy starcie: błąd poczty nie może blokować strony
    skipVerify: true,
    transportOptions: {
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: { user: smtp.user, pass: smtp.pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    },
  })
}

/** Adres strony do linków w mailach. */
export function siteUrl(env: NodeJS.ProcessEnv = process.env): string {
  return (env.NEXT_PUBLIC_SERVER_URL || 'https://mobilny-interes.com').replace(/\/$/, '')
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/**
 * Prosty, czytelny szablon w barwach marki. Jedyny obrazek to logo (z tekstem zastępczym),
 * tabelki zamiast nowoczesnego CSS, bo tak czytają je Outlook i Gmail.
 */
export function emailLayout(opts: {
  title: string
  paragraphs: string[]
  button?: { label: string; href: string }
  rows?: [string, string][]
  footer?: string
}): string {
  const p = opts.paragraphs.map((t) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#1f2a37">${esc(t)}</p>`).join('')
  const rows = opts.rows?.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:6px 0 18px;border-collapse:collapse">${opts.rows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:8px 10px;border-bottom:1px solid #e5e9ef;font-size:13px;color:#5b6675;width:34%;vertical-align:top">${esc(k)}</td><td style="padding:8px 10px;border-bottom:1px solid #e5e9ef;font-size:14px;color:#1f2a37;white-space:pre-wrap">${esc(v)}</td></tr>`,
        )
        .join('')}</table>`
    : ''
  const button = opts.button
    ? `<p style="margin:22px 0"><a href="${esc(opts.button.href)}" style="display:inline-block;background:#00A88E;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:8px">${esc(opts.button.label)}</a></p><p style="margin:0 0 14px;font-size:12px;line-height:1.5;color:#5b6675">Jeśli przycisk nie działa, skopiuj ten adres do przeglądarki:<br><span style="word-break:break-all">${esc(opts.button.href)}</span></p>`
    : ''
  const footer = opts.footer ?? 'Wiadomość wysłana automatycznie przez mobilny-interes.com.'
  return `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(opts.title)}</title></head>
<body style="margin:0;padding:0;background:#f3f6f9;font-family:Inter,Segoe UI,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6f9;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:#ffffff;padding:18px 24px;border-bottom:3px solid #00A88E">${logoHtml()}</td></tr>
<tr><td style="padding:26px 24px 10px">
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:#0B2F4A">${esc(opts.title)}</h1>
${p}${rows}${button}
</td></tr>
<tr><td style="padding:14px 24px 22px;font-size:12px;line-height:1.5;color:#7a8594;border-top:1px solid #e5e9ef">${esc(footer)}${COMPANY_MARK}</td></tr>
</table></td></tr></table></body></html>`
}

/**
 * Logo MI jako obrazek z serwera strony (public/mi/brand/logo.png, ten sam plik co na stronie).
 * Gdy program pocztowy blokuje obrazki, zamiast niego widać granatowy napis „Mobilny Interes” (tekst alt).
 */
function logoHtml(): string {
  const src = `${siteUrl()}/mi/brand/logo.png`
  return `<a href="${esc(siteUrl())}" style="text-decoration:none"><img src="${esc(src)}" width="214" height="40" alt="Mobilny Interes" style="display:block;width:214px;height:40px;border:0;outline:none;color:#0B2F4A;font-family:Manrope,Inter,Segoe UI,Arial,sans-serif;font-size:20px;font-weight:800;line-height:40px"></a>`
}

/** Wersja tekstowa dla programów bez HTML. */
export function emailText(opts: { title: string; paragraphs: string[]; button?: { label: string; href: string }; rows?: [string, string][] }): string {
  return [
    opts.title,
    '',
    ...opts.paragraphs,
    ...(opts.rows?.length ? ['', ...opts.rows.map(([k, v]) => `${k}: ${v}`)] : []),
    ...(opts.button ? ['', `${opts.button.label}: ${opts.button.href}`] : []),
    '',
    '-- ',
    COMPANY_MARK,
  ].join('\n')
}

/** Miejsce na dane firmy w stopce; wypełnia je withCompany() tuż przed wysyłką. */
export const COMPANY_MARK = '<!--MI_COMPANY-->'

type CompanyDetails = { legalName?: string | null; address?: string | null; taxId?: string | null; registrationNumber?: string | null; email?: string | null }
let companyCache: { at: number; lines: string[] } | null = null

/** Dane firmy do stopki maili: z panelu (Dane firmy (do faktur)), z zapasem na nazwę i adres strony. Pamięć 5 min. */
export async function companyLines(payload: Payload): Promise<string[]> {
  if (companyCache && Date.now() - companyCache.at < 5 * 60_000) return companyCache.lines
  let c: CompanyDetails = {}
  try {
    c = (await payload.findGlobal({ slug: 'company-details' as never, overrideAccess: true, depth: 0 })) as CompanyDetails
  } catch {
    // brak danych firmy: zostaje sama nazwa serwisu
  }
  const name = c.legalName?.trim() || 'Mobilny Interes'
  const address = c.address?.trim().replace(/\s*\n\s*/g, ', ')
  const ids = [c.taxId?.trim() && `VAT/NIP: ${c.taxId.trim()}`, c.registrationNumber?.trim() && `Nr rej.: ${c.registrationNumber.trim()}`].filter(Boolean).join(' · ')
  const contact = [siteUrl().replace(/^https?:\/\//, ''), c.email?.trim()].filter(Boolean).join(' · ')
  const lines = [[name, address].filter(Boolean).join(', '), ids, contact].filter((l): l is string => Boolean(l))
  companyCache = { at: Date.now(), lines }
  return lines
}

/** Wstawia dane firmy w stopkę (HTML i tekst). */
export async function withCompany<T extends { html: string; text?: string }>(payload: Payload, msg: T): Promise<T> {
  const lines = await companyLines(payload)
  const html = `<br><span style="color:#97a1ad">${lines.map(esc).join('<br>')}</span>`
  return {
    ...msg,
    html: msg.html.replace(COMPANY_MARK, html),
    text: msg.text?.replace(COMPANY_MARK, lines.join('\n')),
  }
}

/** Do testów: kolejny mail pobierze dane firmy od nowa. */
export function resetCompanyCache(): void {
  companyCache = null
}

/**
 * Wysyła maila i nigdy nie rzuca wyjątkiem: awaria poczty nie może zepsuć formularza ani zaproszenia.
 * Zwraca true, gdy serwer pocztowy przyjął wiadomość.
 */
/** Maile wysyłane w tle (formularze nie czekają na serwer pocztowy). Testy mogą poczekać na nie przez flushEmails(). */
const pending = new Set<Promise<unknown>>()

/** Uruchamia wysyłkę bez czekania na wynik. Błędy trafiają do logów (sendSafe nigdy nie rzuca). */
export function inBackground(task: () => Promise<unknown>): void {
  const p = task()
    .catch(() => undefined)
    .finally(() => pending.delete(p))
  pending.add(p)
}

/** Czeka na wszystkie maile wysyłane w tle (testy, zamykanie serwera). */
export async function flushEmails(): Promise<void> {
  while (pending.size) await Promise.all([...pending])
}

export async function sendSafe(
  payload: Payload,
  msg: { to: string | string[]; subject: string; html: string; text: string; replyTo?: string },
): Promise<boolean> {
  if (!emailEnabled()) {
    payload.logger.info(`EMAIL (wysyłka wyłączona): „${msg.subject}” do ${[msg.to].flat().join(', ')}`)
    return false
  }
  try {
    await payload.sendEmail(await withCompany(payload, msg))
    payload.logger.info(`EMAIL wysłany: „${msg.subject}” do ${[msg.to].flat().join(', ')}`)
    return true
  } catch (err) {
    payload.logger.error({ err }, `EMAIL nie wysłany: „${msg.subject}”`)
    return false
  }
}
