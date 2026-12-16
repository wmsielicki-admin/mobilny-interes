import crypto from 'crypto'
import type { Payload } from 'payload'

import { OWNER_ROLES } from '../access/roles'
import { emailEnabled, sendSafe } from './email'
import { inviteEmail } from './notify'

/**
 * Konto właściciela platformy, zakładane automatycznie przy starcie.
 *
 * OWNER_EMAIL: e-mail właściciela. Jeśli takiego konta nie ma, powstaje z rolami
 * superadmin, admin, moderator, edytor i losowym hasłem, którego nikt nie zna.
 * Właściciel ustawia własne hasło jednorazowym linkiem (ważny 24 h), który trafia do logów
 * serwera (hPanel > Runtime logs) oraz, gdy wysyłka jest skonfigurowana, e-mailem.
 * Dzięki temu ekran „utwórz pierwszego użytkownika” w /admin jest od razu zamknięty.
 *
 * OWNER_RESET=true: przy starcie generuje nowy link (np. gdy poprzedni wygasł).
 */
export const ownerEmails = (env: NodeJS.ProcessEnv = process.env): string[] =>
  Array.from(
    new Set(
      (env.OWNER_EMAIL ?? '')
        .split(/[,;\s]+/)
        .map((e) => e.trim().toLowerCase())
        .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)),
    ),
  )

/** OWNER_EMAIL może zawierać kilka adresów (po przecinku): każdy jest chronionym właścicielem. */
export async function ensureOwner(payload: Payload) {
  const emails = ownerEmails()
  for (const [i, email] of emails.entries()) {
    try {
      await ensureOneOwner(payload, email, i === 0)
    } catch (err) {
      payload.logger.error({ err, msg: `OWNER: nie udało się przygotować konta ${email}` })
    }
  }
}

async function ensureOneOwner(payload: Payload, email: string, primary: boolean) {

  const found = await payload.find({
    collection: 'users',
    where: { email: { equals: email } },
    limit: 1,
    overrideAccess: true,
    showHiddenFields: true,
  })
  let created = false
  const existing = found.docs[0]
  if (!existing) {
    await payload.create({
      collection: 'users',
      data: {
        email,
        name: (primary && process.env.OWNER_NAME) || 'Właściciel',
        roles: OWNER_ROLES,
        // Kolejni właściciele muszą włączyć kod z aplikacji, zanim wejdą do panelu
        twoFactorRequired: !primary,
        password: crypto.randomBytes(32).toString('base64url'),
      },
      overrideAccess: true,
      context: { trusted: true },
    })
    created = true
  } else if (!OWNER_ROLES.every((r) => (existing.roles ?? []).includes(r))) {
    // Właściciel zawsze ma komplet ról
    await payload.update({
      collection: 'users',
      id: existing.id,
      data: { roles: Array.from(new Set([...(existing.roles ?? []), ...OWNER_ROLES])) },
      overrideAccess: true,
      context: { trusted: true },
    })
  }

  if (created || process.env.OWNER_RESET === 'true') {
    // Serwer bywa restartowany kilka razy na godzinę. Ważny link zostaje ten sam,
    // żeby restart nie unieważniał linku, który właściciel już dostał.
    const pending = existing as
      | (typeof existing & { resetPasswordToken?: string | null; resetPasswordExpiration?: string | null })
      | undefined
    const stillValid =
      !created &&
      pending?.resetPasswordToken &&
      pending.resetPasswordExpiration &&
      new Date(pending.resetPasswordExpiration).getTime() > Date.now() + 60 * 60 * 1000
    const token = stillValid
      ? pending!.resetPasswordToken
      : await payload.forgotPassword({
          collection: 'users',
          data: { email },
          disableEmail: true,
          overrideAccess: true,
        })
    const base = (process.env.NEXT_PUBLIC_SERVER_URL || '').replace(/\/$/, '')
    payload.logger.info(`OWNER SETUP LINK (24 h, jednorazowy): ${base}/admin/reset/${token}`)
    // Nowy link (nie ten sam po restarcie) idzie też e-mailem, gdy wysyłka działa
    if (!stillValid && emailEnabled()) await sendSafe(payload, { to: email, ...inviteEmail(`${base}/admin/reset/${token}`, 'Właściciel') })
  }
}

/**
 * Awaryjne wyłączenie weryfikacji dwuetapowej, gdy jedyny superadministrator straci telefon
 * i kody zapasowe: RESET_2FA_EMAIL=adres@konta w zmiennych hostingu, restart, a potem usunąć zmienną.
 */
export async function resetTwoFactorFromEnv(payload: Payload) {
  const email = process.env.RESET_2FA_EMAIL?.trim().toLowerCase()
  if (!email) return
  const found = await payload.find({ collection: 'users', where: { email: { equals: email } }, limit: 1, overrideAccess: true, depth: 0 })
  const user = found.docs[0]
  if (!user?.twoFactorEnabled) return
  await payload.update({
    collection: 'users',
    id: user.id,
    data: { twoFactorEnabled: false, twoFactorSecret: null, twoFactorPendingSecret: null, twoFactorBackupCodes: null, twoFactorLastStep: null, twoFactorSessions: null } as never,
    overrideAccess: true,
    context: { trusted: true },
  })
  payload.logger.warn(`2FA: wyłączono weryfikację dwuetapową dla ${email} (RESET_2FA_EMAIL). Usuń tę zmienną z ustawień hostingu.`)
}
