import type { CollectionConfig } from 'payload'

import { hasRole } from '../access/roles'
import { LOGIN_LOG_RETENTION_DAYS } from '../lib/loginLog'

/**
 * Historia logowań: tylko do odczytu, wyłącznie dla administratorów.
 * Wpisy dodaje aplikacja (src/lib/loginLog.ts), usuwa je automatyczna retencja.
 */
export const LoginEvents: CollectionConfig = {
  slug: 'login-events',
  labels: { singular: { pl: 'Logowanie', en: 'Sign-in' }, plural: { pl: 'Historia logowań', en: 'Sign-in history' } },
  defaultSort: '-createdAt',
  admin: {
    group: { pl: 'Klienci', en: 'Customers' },
    useAsTitle: 'email',
    defaultColumns: ['createdAt', 'outcome', 'email', 'source', 'device', 'browser', 'os', 'ipMasked', 'newDevice'],
    listSearchableFields: ['email', 'ipMasked'],
    pagination: { defaultLimit: 50 },
    description: {
      pl: `Kto i kiedy logował się do panelu i na stronie, z jakiego urządzenia, oraz nieudane próby. Adres IP jest skrócony (RODO), wpisy znikają po ${LOGIN_LOG_RETENTION_DAYS} dniach. Wykresy dzień po dniu: link „Statystyki” nad tabelą.`,
      en: `Who signed in to the panel and the website, when and on what device, plus failed attempts. IP addresses are shortened (GDPR); entries are deleted after ${LOGIN_LOG_RETENTION_DAYS} days.`,
    },
    components: { beforeListTable: ['@/components/admin/LoginEventsSummary'] },
  },
  access: {
    read: ({ req }) => hasRole(req.user, 'admin'),
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  timestamps: true,
  fields: [
    {
      name: 'outcome',
      type: 'select',
      required: true,
      index: true,
      label: { pl: 'Wynik', en: 'Result' },
      options: [
        { label: { pl: 'Zalogowano', en: 'Signed in' }, value: 'success' },
        { label: { pl: 'Złe hasło', en: 'Wrong password' }, value: 'failed' },
        { label: { pl: 'Nieznany e-mail', en: 'Unknown email' }, value: 'unknown_email' },
        { label: { pl: 'Konto zablokowane', en: 'Account locked' }, value: 'locked' },
        { label: { pl: 'Kod 2FA poprawny', en: '2FA code OK' }, value: 'twofa_ok' },
        { label: { pl: 'Zły kod 2FA', en: 'Wrong 2FA code' }, value: 'twofa_failed' },
      ],
    },
    {
      name: 'source',
      type: 'select',
      label: { pl: 'Gdzie', en: 'Where' },
      options: [
        { label: { pl: 'Panel', en: 'Admin panel' }, value: 'panel' },
        { label: { pl: 'Strona', en: 'Website' }, value: 'site' },
        { label: { pl: 'Rejestracja', en: 'Sign-up' }, value: 'register' },
        { label: { pl: 'Potwierdzenie hasłem', en: 'Password confirmation' }, value: 'confirm' },
      ],
    },
    { name: 'email', type: 'text', index: true, label: { pl: 'E-mail', en: 'Email' } },
    { name: 'user', type: 'relationship', relationTo: 'users', index: true, label: { pl: 'Konto', en: 'Account' } },
    {
      name: 'device',
      type: 'select',
      label: { pl: 'Urządzenie', en: 'Device' },
      options: [
        { label: { pl: 'Komputer', en: 'Desktop' }, value: 'desktop' },
        { label: { pl: 'Telefon', en: 'Phone' }, value: 'mobile' },
        { label: { pl: 'Tablet', en: 'Tablet' }, value: 'tablet' },
        { label: { pl: 'Program / bot', en: 'Bot' }, value: 'bot' },
        { label: { pl: 'Nieznane', en: 'Unknown' }, value: 'unknown' },
      ],
    },
    { name: 'browser', type: 'text', label: { pl: 'Przeglądarka', en: 'Browser' } },
    { name: 'os', type: 'text', label: { pl: 'System', en: 'OS' } },
    {
      name: 'ipMasked',
      type: 'text',
      label: { pl: 'Adres IP (skrócony)', en: 'IP address (shortened)' },
      admin: { description: { pl: 'Ostatni blok adresu jest wyzerowany.', en: 'The last block is zeroed.' } },
    },
    { name: 'country', type: 'text', label: { pl: 'Kraj', en: 'Country' } },
    {
      name: 'newDevice',
      type: 'checkbox',
      label: { pl: 'Nowe urządzenie', en: 'New device' },
      admin: { description: { pl: 'Pierwsze udane logowanie tego konta z tej przeglądarki, systemu i adresu.', en: 'First successful sign-in from this browser, OS and address.' } },
    },
    // Skrót pełnego IP (HMAC): pozwala rozpoznać ten sam adres, nie ujawniając go
    { name: 'ipHash', type: 'text', index: true, admin: { hidden: true } },
    { name: 'userAgent', type: 'text', label: { pl: 'Pełny opis przeglądarki', en: 'User agent' } },
  ],
}
