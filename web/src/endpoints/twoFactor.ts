import type { Endpoint, PayloadRequest } from 'payload'
import QRCode from 'qrcode'

import { STAFF_ROLES, rolesOf, twoFactorPending, type TwoFactorSession } from '../access/roles'
import { rateLimited } from '../lib/antispam'
import { clientMeta, recordLogin } from '../lib/loginLog'
import {
  generateBackupCodes,
  generateSecret,
  hashBackupCode,
  normalizeBackupCode,
  otpauthUri,
  verifyTotp,
} from '../lib/totp'

/**
 * Weryfikacja dwuetapowa dla kont zespołu (kod z aplikacji uwierzytelniającej).
 *
 * GET  /api/users/2fa/status          stan dla zalogowanego konta
 * POST /api/users/2fa/setup           nowy sekret + kod QR (jeszcze nieaktywny)
 * POST /api/users/2fa/enable {code}   potwierdza pierwszym kodem, włącza, zwraca kody zapasowe
 * POST /api/users/2fa/verify {code}   po zalogowaniu hasłem: kod z aplikacji albo kod zapasowy
 * POST /api/users/2fa/disable {code}  wyłącza (wymaga aktualnego kodu)
 * POST /api/users/2fa/backup-codes {code}  nowe kody zapasowe (stare przestają działać)
 */

const SESSION_SECONDS = 60 * 60 * 24 * 14 // jak tokenExpiration kolekcji users
const MAX_ATTEMPTS = 8 // błędnych kodów na 10 minut

type TwoFactorDoc = {
  id: number
  email: string
  twoFactorEnabled?: boolean | null
  twoFactorSecret?: string | null
  twoFactorPendingSecret?: string | null
  twoFactorBackupCodes?: string[] | null
  twoFactorLastStep?: number | null
  twoFactorSessions?: TwoFactorSession[] | null
}

const json = (body: unknown, status = 200) => Response.json(body, { status })
const fail = (error: string, status = 400) => json({ error }, status)

const isStaffAccount = (req: PayloadRequest) => rolesOf(req.user).some((r) => STAFF_ROLES.includes(r))

/** Osoba z dostępem do firmy w Pulsie (/puls) też może włączyć kod logowania. */
async function isPulsMember(req: PayloadRequest): Promise<boolean> {
  if (!req.user) return false
  const res = await req.payload.count({ collection: 'puls-firms', where: { members: { contains: req.user.id } }, overrideAccess: true })
  return res.totalDocs > 0
}

const canUseTwoFactor = async (req: PayloadRequest) => Boolean(req.user) && (isStaffAccount(req) || (await isPulsMember(req)))
const NOT_ALLOWED = 'Weryfikację dwuetapową włącza się dla kont zespołu i osób z dostępem do Pulsu Firmy.'

async function readCode(req: PayloadRequest): Promise<string> {
  if (!String(req.headers.get('content-type') ?? '').includes('application/json')) return ''
  const body = (await req.json?.().catch(() => null)) as { code?: unknown } | null
  return String(body?.code ?? '').trim().slice(0, 40)
}

const load = (req: PayloadRequest) =>
  req.payload.findByID({
    collection: 'users',
    id: req.user!.id,
    depth: 0,
    overrideAccess: true,
    showHiddenFields: true,
  }) as unknown as Promise<TwoFactorDoc>

const save = (req: PayloadRequest, data: Partial<TwoFactorDoc>) =>
  req.payload.update({
    collection: 'users',
    id: req.user!.id,
    data: data as never,
    depth: 0,
    overrideAccess: true,
    context: { trusted: true },
  })

/** Ta sesja (logowanie) jest potwierdzona na 14 dni; wygasłe wpisy usuwamy. */
function withSession(doc: TwoFactorDoc, sid: string | undefined): TwoFactorSession[] {
  const now = Date.now()
  const kept = (doc.twoFactorSessions ?? []).filter((s) => s?.exp > now && s.sid !== sid)
  if (sid) kept.push({ sid, exp: now + SESSION_SECONDS * 1000 })
  return kept.slice(-20)
}

const sidOf = (req: PayloadRequest) => (req.user as { _sid?: string } | null)?._sid

/**
 * Sprawdza kod z aplikacji albo kod zapasowy. Zwraca zmiany do zapisania (zużyty kod zapasowy,
 * ostatnie okno czasowe) albo null przy błędnym kodzie.
 */
function checkCode(doc: TwoFactorDoc, code: string): { usedBackup: boolean; data: Partial<TwoFactorDoc> } | null {
  if (!doc.twoFactorSecret) return null
  const step = verifyTotp(doc.twoFactorSecret, code, { lastStep: doc.twoFactorLastStep })
  if (step !== null) return { usedBackup: false, data: { twoFactorLastStep: step } }
  const normalized = normalizeBackupCode(code)
  if (normalized.length !== 10) return null
  const hash = hashBackupCode(normalized)
  const codes = doc.twoFactorBackupCodes ?? []
  if (!codes.includes(hash)) return null
  return { usedBackup: true, data: { twoFactorBackupCodes: codes.filter((c) => c !== hash) } }
}

const tooMany = () => fail('Za dużo błędnych kodów. Odczekaj 10 minut i spróbuj ponownie.', 429)

const status: Endpoint = {
  path: '/2fa/status',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return fail('Zaloguj się.', 401)
    const doc = await load(req)
    return json({
      email: doc.email,
      staff: isStaffAccount(req),
      enabled: Boolean(doc.twoFactorEnabled),
      pending: twoFactorPending(req.user),
      backupCodesLeft: (doc.twoFactorBackupCodes ?? []).length,
    })
  },
}

const setup: Endpoint = {
  path: '/2fa/setup',
  method: 'post',
  handler: async (req) => {
    if (!(await canUseTwoFactor(req))) return fail(NOT_ALLOWED, 403)
    const doc = await load(req)
    if (doc.twoFactorEnabled) return fail('Weryfikacja dwuetapowa jest już włączona.', 409)
    const secret = generateSecret()
    await save(req, { twoFactorPendingSecret: secret })
    // Nazwa w aplikacji z kodami: osoby spoza zespołu widzą nazwę pulpitu, z którego korzystają
    const uri = otpauthUri(secret, doc.email, isStaffAccount(req) ? undefined : 'Puls Firmy')
    const qr = await QRCode.toDataURL(uri, { margin: 1, width: 240, errorCorrectionLevel: 'M' })
    return json({ secret, uri, qr })
  },
}

const enable: Endpoint = {
  path: '/2fa/enable',
  method: 'post',
  handler: async (req) => {
    if (!req.user || !(await canUseTwoFactor(req))) return fail(NOT_ALLOWED, 403)
    if (rateLimited(`2fa:${req.user.id}`, MAX_ATTEMPTS)) return tooMany()
    const code = await readCode(req)
    const doc = await load(req)
    if (doc.twoFactorEnabled) return fail('Weryfikacja dwuetapowa jest już włączona.', 409)
    if (!doc.twoFactorPendingSecret) return fail('Zacznij od nowa: kliknij „Włącz weryfikację dwuetapową”.', 409)
    const step = verifyTotp(doc.twoFactorPendingSecret, code)
    if (step === null) return fail('Kod się nie zgadza. Wpisz aktualny kod z aplikacji (zmienia się co 30 sekund).')
    const backupCodes = generateBackupCodes()
    await save(req, {
      twoFactorEnabled: true,
      twoFactorSecret: doc.twoFactorPendingSecret,
      twoFactorPendingSecret: null,
      twoFactorLastStep: step,
      twoFactorBackupCodes: backupCodes.map(hashBackupCode),
      twoFactorSessions: withSession(doc, sidOf(req)),
    })
    req.payload.logger.info(`2FA: ${doc.email} włączył weryfikację dwuetapową`)
    return json({ ok: true, backupCodes })
  },
}

const verify: Endpoint = {
  path: '/2fa/verify',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return fail('Zaloguj się ponownie.', 401)
    if (rateLimited(`2fa:${req.user.id}`, MAX_ATTEMPTS)) return tooMany()
    const code = await readCode(req)
    const doc = await load(req)
    if (!doc.twoFactorEnabled) return json({ ok: true })
    const sid = sidOf(req)
    if (!sid) return fail('Zaloguj się ponownie.', 401)
    const result = checkCode(doc, code)
    if (!result) {
      req.payload.logger.warn(`2FA: błędny kod przy logowaniu ${doc.email}`)
      await recordLogin(req.payload, { outcome: 'twofa_failed', source: 'panel', email: doc.email, userId: req.user.id, meta: clientMeta(req.headers) })
      return fail('Kod się nie zgadza. Wpisz aktualny kod z aplikacji albo jeden z kodów zapasowych.')
    }
    await save(req, { ...result.data, twoFactorSessions: withSession(doc, sid) })
    await recordLogin(req.payload, { outcome: 'twofa_ok', source: 'panel', email: doc.email, userId: req.user.id, meta: clientMeta(req.headers) })
    const left = result.usedBackup ? (result.data.twoFactorBackupCodes ?? []).length : (doc.twoFactorBackupCodes ?? []).length
    req.payload.logger.info(`2FA: ${doc.email} potwierdził logowanie${result.usedBackup ? ` kodem zapasowym (zostało ${left})` : ''}`)
    return json({ ok: true, usedBackup: result.usedBackup, backupCodesLeft: left })
  },
}

/** Zmiany przy włączonej weryfikacji wymagają potwierdzonej sesji i aktualnego kodu. */
async function confirmed(req: PayloadRequest): Promise<{ doc: TwoFactorDoc; data: Partial<TwoFactorDoc> } | Response> {
  if (!req.user) return fail('Zaloguj się.', 401)
  if (twoFactorPending(req.user)) return fail('Najpierw potwierdź logowanie kodem.', 403)
  if (rateLimited(`2fa:${req.user.id}`, MAX_ATTEMPTS)) return tooMany()
  const code = await readCode(req)
  const doc = await load(req)
  if (!doc.twoFactorEnabled) return fail('Weryfikacja dwuetapowa nie jest włączona.', 409)
  const result = checkCode(doc, code)
  if (!result) return fail('Kod się nie zgadza.')
  return { doc, data: result.data }
}

const disable: Endpoint = {
  path: '/2fa/disable',
  method: 'post',
  handler: async (req) => {
    const r = await confirmed(req)
    if (r instanceof Response) return r
    if ((r.doc as { twoFactorRequired?: boolean | null }).twoFactorRequired)
      return fail('Na tym koncie weryfikacja dwuetapowa jest obowiązkowa i nie można jej wyłączyć.', 403)
    await save(req, {
      twoFactorEnabled: false,
      twoFactorSecret: null,
      twoFactorPendingSecret: null,
      twoFactorBackupCodes: null,
      twoFactorLastStep: null,
      twoFactorSessions: null,
    })
    req.payload.logger.warn(`2FA: ${r.doc.email} wyłączył weryfikację dwuetapową`)
    return json({ ok: true })
  },
}

const backupCodes: Endpoint = {
  path: '/2fa/backup-codes',
  method: 'post',
  handler: async (req) => {
    const r = await confirmed(req)
    if (r instanceof Response) return r
    const codes = generateBackupCodes()
    await save(req, { ...r.data, twoFactorBackupCodes: codes.map(hashBackupCode) })
    req.payload.logger.info(`2FA: ${r.doc.email} wygenerował nowe kody zapasowe`)
    return json({ ok: true, backupCodes: codes })
  },
}

export const twoFactorEndpoints: Endpoint[] = [status, setup, enable, verify, disable, backupCodes]
