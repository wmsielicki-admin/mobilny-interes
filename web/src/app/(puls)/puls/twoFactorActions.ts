'use server'

import QRCode from 'qrcode'

import { rateLimited } from '@/lib/antispam'
import { getPayloadClient } from '@/lib/payload'
import { loadAccount, readSessionUser, setSessionCookie, type PulsAccountDoc } from '@/lib/puls/auth'
import { generateBackupCodes, generateSecret, hashBackupCode, normalizeBackupCode, otpauthUri, verifyTotp } from '@/lib/totp'

/**
 * Kod logowania (TOTP) dla kont Pulsu: własne akcje Pulsu, bez /api/users/2fa Mobilnego Interesu.
 * Te same odpowiedzi co dawne wywołania, więc ekran Bezpieczeństwo i Kod logowania działają bez zmian.
 */
type Op = 'status' | 'setup' | 'enable' | 'verify' | 'disable' | 'backup-codes'
type Result = Record<string, unknown> & { error?: string }

const MAX_ATTEMPTS = 8 // błędnych kodów na 10 minut

function checkCode(doc: PulsAccountDoc, code: string): { usedBackup: boolean; data: Partial<PulsAccountDoc> } | null {
  if (!doc.totpSecret) return null
  const step = verifyTotp(doc.totpSecret, code, { lastStep: doc.totpLastStep })
  if (step !== null) return { usedBackup: false, data: { totpLastStep: step } }
  const normalized = normalizeBackupCode(code)
  if (normalized.length !== 10) return null
  const hash = hashBackupCode(normalized)
  const codes = doc.totpBackupCodes ?? []
  if (!codes.includes(hash)) return null
  return { usedBackup: true, data: { totpBackupCodes: codes.filter((c) => c !== hash) } }
}

export async function pulsTwoFactor(op: Op, body?: { code?: unknown }): Promise<Result> {
  const payload = await getPayloadClient()
  const session = await readSessionUser(payload)
  if (!session) return { error: 'Zaloguj się ponownie.' }
  const { doc, codeOk } = session
  const code = String(body?.code ?? '').trim().slice(0, 40)
  const save = (data: Partial<PulsAccountDoc>) => payload.update({ collection: 'puls-accounts', id: doc.id, data: data as never, overrideAccess: true })
  const limited = () => rateLimited(`puls-2fa:${doc.id}`, MAX_ATTEMPTS)
  const tooMany = { error: 'Za dużo błędnych kodów. Odczekaj 10 minut i spróbuj ponownie.' }

  if (op === 'status') return { email: doc.email, enabled: Boolean(doc.totpEnabled), pending: Boolean(doc.totpEnabled) && !codeOk, backupCodesLeft: (doc.totpBackupCodes ?? []).length }

  if (op === 'verify') {
    if (!doc.totpEnabled) return { ok: true }
    if (limited()) return tooMany
    const r = checkCode(doc, code)
    if (!r) {
      payload.logger.warn(`PULS 2FA: błędny kod przy logowaniu ${doc.email}`)
      return { error: 'Kod się nie zgadza. Wpisz aktualny kod z aplikacji albo jeden z kodów zapasowych.' }
    }
    await save(r.data)
    await setSessionCookie(payload, doc, true)
    const left = r.usedBackup ? (r.data.totpBackupCodes ?? []).length : (doc.totpBackupCodes ?? []).length
    payload.logger.info(`PULS 2FA: ${doc.email} potwierdził logowanie${r.usedBackup ? ` kodem zapasowym (zostało ${left})` : ''}`)
    return { ok: true, usedBackup: r.usedBackup, backupCodesLeft: left }
  }

  // Zmiany ustawień kodu: tylko w potwierdzonej sesji
  if (doc.totpEnabled && !codeOk) return { error: 'Najpierw potwierdź logowanie kodem.' }

  if (op === 'setup') {
    if (doc.totpEnabled) return { error: 'Kod logowania jest już włączony.' }
    const secret = generateSecret()
    await save({ totpPendingSecret: secret })
    const uri = otpauthUri(secret, doc.email, 'Puls Firmy')
    const qr = await QRCode.toDataURL(uri, { margin: 1, width: 240, errorCorrectionLevel: 'M' })
    return { secret, uri, qr }
  }

  if (op === 'enable') {
    if (limited()) return tooMany
    if (doc.totpEnabled) return { error: 'Kod logowania jest już włączony.' }
    if (!doc.totpPendingSecret) return { error: 'Zacznij od nowa: kliknij „Włącz kod logowania”.' }
    const step = verifyTotp(doc.totpPendingSecret, code)
    if (step === null) return { error: 'Kod się nie zgadza. Wpisz aktualny kod z aplikacji (zmienia się co 30 sekund).' }
    const backupCodes = generateBackupCodes()
    await save({ totpEnabled: true, totpSecret: doc.totpPendingSecret, totpPendingSecret: null, totpLastStep: step, totpBackupCodes: backupCodes.map(hashBackupCode) })
    const fresh = await loadAccount(payload, doc.id)
    if (fresh) await setSessionCookie(payload, fresh, true)
    payload.logger.info(`PULS 2FA: ${doc.email} włączył kod logowania`)
    return { ok: true, backupCodes }
  }

  if (op === 'disable' || op === 'backup-codes') {
    if (limited()) return tooMany
    if (!doc.totpEnabled) return { error: 'Kod logowania nie jest włączony.' }
    const r = checkCode(doc, code)
    if (!r) return { error: 'Kod się nie zgadza.' }
    if (op === 'disable') {
      await save({ totpEnabled: false, totpSecret: null, totpPendingSecret: null, totpBackupCodes: null, totpLastStep: null })
      payload.logger.warn(`PULS 2FA: ${doc.email} wyłączył kod logowania`)
      return { ok: true }
    }
    const codes = generateBackupCodes()
    await save({ ...r.data, totpBackupCodes: codes.map(hashBackupCode) })
    payload.logger.info(`PULS 2FA: ${doc.email} wygenerował nowe kody zapasowe`)
    return { ok: true, backupCodes: codes }
  }
  return { error: 'Nieznana operacja.' }
}
