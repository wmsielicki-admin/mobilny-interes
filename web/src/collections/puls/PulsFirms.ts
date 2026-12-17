import type { CollectionConfig } from 'payload'

// Puls to osobny projekt: żadnego dostępu przez API ani panel Mobilnego Interesu, tylko serwer Pulsu (overrideAccess)
const none = () => false

/**
 * Puls Firmy: firmy (osobny pulpit kosztów i rentowności pod /puls).
 * Ukryte w panelu /admin i niedostępne z API dla nikogo (osobny projekt):
 * członkowie firmy pracują wyłącznie przez strony /puls, które same sprawdzają członkostwo.
 */
export const PulsFirms: CollectionConfig = {
  slug: 'puls-firms',
  labels: { singular: { pl: 'Firma (Puls)', en: 'Company (Puls)' }, plural: { pl: 'Firmy (Puls)', en: 'Companies (Puls)' } },
  admin: { hidden: true, useAsTitle: 'name' },
  access: {
    read: none,
    create: none,
    update: none,
    delete: none,
  },
  fields: [
    { name: 'name', type: 'text', required: true, label: { pl: 'Nazwa firmy', en: 'Company name' } },
    { name: 'members', type: 'relationship', relationTo: 'puls-accounts', hasMany: true, label: { pl: 'Osoby z dostępem', en: 'Members' } },
    // Właściciele (podzbiór osób z dostępem): dodają i usuwają osoby w /puls/[firma]/ustawienia
    { name: 'managers', type: 'relationship', relationTo: 'puls-accounts', hasMany: true, label: { pl: 'Właściciele', en: 'Owners' } },
    // Działy, składniki przychodów i kosztów, reguły przypisania, udziały w kosztach wspólnych (src/lib/puls/types.ts)
    { name: 'settings', type: 'json', label: { pl: 'Ustawienia', en: 'Settings' } },
    // Połączenie z Saldeo Smart: login, identyfikator firmy i ZASZYFROWANY token API (src/lib/puls/secret.ts).
    // Osobno od ustawień, bo ustawienia trafiają do przeglądarki, a token nigdy.
    { name: 'saldeo', type: 'json', label: { pl: 'Saldeo Smart', en: 'Saldeo Smart' }, access: { read: () => false, update: () => false } },
    // Połączenie z KSeF: NIP i ZASZYFROWANY token KSeF (uprawnienie „dostęp do faktur”), jak token Saldeo
    { name: 'ksef', type: 'json', label: { pl: 'KSeF', en: 'KSeF' }, access: { read: () => false, update: () => false } },
  ],
}

/** Jeden dokument = jeden miesiąc jednej firmy: wszystkie kwoty (ręczne i z raportów) jako wiersze JSON. */
export const PulsMonths: CollectionConfig = {
  slug: 'puls-months',
  labels: { singular: { pl: 'Miesiąc (Puls)', en: 'Month (Puls)' }, plural: { pl: 'Miesiące (Puls)', en: 'Months (Puls)' } },
  admin: { hidden: true, useAsTitle: 'month' },
  access: {
    read: none,
    create: none,
    update: none,
    delete: none,
  },
  indexes: [{ fields: ['firm', 'month'], unique: true }],
  fields: [
    { name: 'firm', type: 'relationship', relationTo: 'puls-firms', required: true, index: true, label: { pl: 'Firma', en: 'Company' } },
    { name: 'month', type: 'text', required: true, index: true, label: { pl: 'Miesiąc (RRRR-MM)', en: 'Month (YYYY-MM)' } },
    { name: 'lines', type: 'json', label: { pl: 'Kwoty', en: 'Lines' } },
    { name: 'imports', type: 'json', label: { pl: 'Wczytane raporty', en: 'Imports' } },
    // Gotówka: stany kont, wpływy i wypłaty miesiąca (widok /puls/[firma]/gotowka)
    { name: 'cash', type: 'json', label: { pl: 'Gotówka', en: 'Cash' } },
  ],
}
