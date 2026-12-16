/**
 * Ochrona publicznych formularzy przed botami.
 *
 * Każde zgłoszenie dostaje jedną z ocen:
 * - 'ok'    – zapisujemy normalnie,
 * - 'spam'  – zapisujemy z oznaczeniem „Spam” (bez e-maili i bez wpisu w CRM), żeby człowiek
 *             złapany przez pomyłkę nie przepadł; dotyczy formularzy, które mają status spam,
 * - 'drop'  – nie zapisujemy (pułapka na boty, za dużo zgłoszeń z jednego adresu).
 *
 * Sygnały:
 * 1. Pułapka (pole „website”, niewidoczne dla ludzi) – wypełniają je tylko boty.
 * 2. Czas wypełnienia – formularz dostaje znacznik czasu po załadowaniu w przeglądarce (BotGuard).
 *    Brak znacznika (bot bez JavaScriptu) albo wysyłka szybciej niż w 3 s = podejrzane.
 * 3. Treść – adres strony w polu „imię”, nasz własny adres w wiadomości (typowe dla spamu SEO),
 *    dużo linków, frazy z ofert pozycjonowania.
 * 4. Limit – maks. kilka zgłoszeń z jednego adresu IP w ciągu 10 minut.
 */

export const HONEYPOT_FIELD = 'website'
export const STARTED_FIELD = 'ft'
export const MIN_FILL_MS = 3000

export type Verdict = 'ok' | 'spam' | 'drop'
export type SpamReason = 'honeypot' | 'rate' | 'noTimer' | 'tooFast' | 'content'

const SEO_PHRASES = [
  /search (index|engine|results)/i,
  /\bseo\b/i,
  /backlinks?/i,
  /website traffic/i,
  /\b(first|top) page of google/i,
  /\branking\b/i,
  /\bguest post/i,
  /\bweb ?master\b/i,
  /\bcrypto|bitcoin|casino|viagra|loan offer/i,
  /\bunsubscribe\b.*\breply\b/i,
]
const URL_RE = /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|xyz|ru|top|info|biz)\b/i

/** Treść typowa dla spamu (bez fałszywych alarmów na zwykłe zapytania o firmę). */
export function looksLikeSpam(fields: { name?: string; message?: string }, ownHosts: string[] = ['mobilny-interes.com']): boolean {
  const name = fields.name ?? ''
  const message = fields.message ?? ''
  if (URL_RE.test(name)) return true
  const lower = message.toLowerCase()
  if (ownHosts.some((h) => lower.includes(h.toLowerCase()))) return true
  const links = message.match(/https?:\/\/|www\./gi)?.length ?? 0
  if (links >= 3) return true
  const phrases = SEO_PHRASES.filter((re) => re.test(message)).length
  return phrases >= 2 || (phrases >= 1 && links >= 1)
}

// --- limit zgłoszeń (pamięć procesu; wystarcza na hostingu z jednym procesem aplikacji) ---
const WINDOW_MS = 10 * 60 * 1000
const hits = new Map<string, number[]>()

export function rateLimited(key: string, max: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS)
  recent.push(now)
  hits.set(key, recent)
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k)
  }
  return recent.length > max
}

export function resetRateLimits() {
  hits.clear()
}

/** Pierwszy adres z X-Forwarded-For (hosting stoi za proxy), inaczej X-Real-IP. */
export function clientIp(h: Headers): string {
  const xff = h.get('x-forwarded-for')
  if (xff) return xff.split(',')[0]!.trim()
  return h.get('x-real-ip') ?? 'unknown'
}

export function checkSubmission(
  fd: FormData,
  opts: { form: string; ip: string; max?: number; content?: { name?: string; message?: string }; now?: number },
): { verdict: Verdict; reason?: SpamReason } {
  const now = opts.now ?? Date.now()
  const trap = fd.get(HONEYPOT_FIELD)
  if (typeof trap === 'string' && trap.trim()) return { verdict: 'drop', reason: 'honeypot' }
  if (rateLimited(`${opts.form}:${opts.ip}`, opts.max ?? 5, now)) return { verdict: 'drop', reason: 'rate' }
  const started = Number(fd.get(STARTED_FIELD))
  if (!Number.isFinite(started) || started <= 0) return { verdict: 'spam', reason: 'noTimer' }
  if (now - started < MIN_FILL_MS) return { verdict: 'spam', reason: 'tooFast' }
  if (opts.content && looksLikeSpam(opts.content)) return { verdict: 'spam', reason: 'content' }
  return { verdict: 'ok' }
}
