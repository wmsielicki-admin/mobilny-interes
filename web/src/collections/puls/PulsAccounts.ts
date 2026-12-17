import type { CollectionConfig } from 'payload'

/**
 * Puls Firmy: własne konta (osobno od kont Mobilnego Interesu w `users`).
 * Logowanie, sesja, reset hasła i kod logowania (2FA) obsługuje sam Puls (src/lib/puls/auth.ts).
 * Niedostępne z API ani w panelu /admin: tylko kod serwera Pulsu z overrideAccess.
 */
const none = () => false

export const PulsAccounts: CollectionConfig = {
  slug: 'puls-accounts',
  labels: { singular: { pl: 'Konto (Puls)', en: 'Account (Puls)' }, plural: { pl: 'Konta (Puls)', en: 'Accounts (Puls)' } },
  admin: { hidden: true, useAsTitle: 'email' },
  access: { read: none, create: none, update: none, delete: none },
  fields: [
    { name: 'email', type: 'text', required: true, unique: true, index: true },
    { name: 'name', type: 'text' },
    // Superadministrator Pulsu: zakłada firmy, widzi wszystkie, zmienia teksty Pulsu
    { name: 'superadmin', type: 'checkbox', defaultValue: false },
    // Hasło: PBKDF2-SHA256 (ten sam format co Payload, więc przeniesione hasła działają)
    { name: 'hash', type: 'text' },
    { name: 'salt', type: 'text' },
    { name: 'sessionVersion', type: 'number', defaultValue: 1 },
    { name: 'failedLogins', type: 'number', defaultValue: 0 },
    { name: 'lockUntil', type: 'date' },
    { name: 'resetHash', type: 'text', index: true },
    { name: 'resetExpires', type: 'date' },
    { name: 'totpEnabled', type: 'checkbox', defaultValue: false },
    { name: 'totpSecret', type: 'text' },
    { name: 'totpPendingSecret', type: 'text' },
    { name: 'totpBackupCodes', type: 'json' },
    { name: 'totpLastStep', type: 'number' },
    // Id konta w `users`, z którego przeniesiono to konto (tylko przy migracji)
    { name: 'legacyUser', type: 'number' },
  ],
}
