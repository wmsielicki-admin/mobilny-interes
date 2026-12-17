import type { GlobalConfig } from 'payload'

import { roles } from '../../access/roles'

/**
 * Teksty ekranów Pulsu Firmy zmienione przez administratora: { "tekst oryginalny": "nowy tekst" }.
 * Edycja w /puls/teksty (link w Setup na pulpicie), więc w menu panelu ukryte.
 */
export const PulsTexts: GlobalConfig = {
  slug: 'puls-texts',
  label: { pl: 'Teksty Pulsu Firmy', en: 'Puls texts' },
  admin: { hidden: true },
  access: { read: roles('admin'), update: roles('admin') },
  fields: [{ name: 'overrides', type: 'json', label: { pl: 'Zmienione teksty', en: 'Overrides' } }],
}
