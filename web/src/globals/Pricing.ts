import type { GlobalConfig } from 'payload'

import { roles } from '../access/roles'
import { revalidateGlobal } from '../hooks/revalidate'
import { DEFAULT_PRICING } from '../lib/pricing'

/**
 * Cennik domyślny (publiczna strona /pricing i wyliczanie prowizji). Warunki uzgodnione indywidualnie
 * ustawia się w ogłoszeniu (zakładka „Warunki i prowizja”), a kwotę przy finalizacji w rozmowie.
 */
export const Pricing: GlobalConfig = {
  slug: 'pricing',
  label: { pl: 'Cennik', en: 'Pricing' },
  admin: {
    group: { pl: 'Ustawienia', en: 'Settings' },
    description: {
      pl: 'Ceny domyślne, netto. Dla konkretnego sprzedającego możesz po uzgodnieniu ustawić inne warunki w ogłoszeniu: zakładka „Warunki i prowizja”.',
      en: 'Default net prices. Individual terms agreed with a seller are set on the listing: “Terms & commission” tab.',
    },
  },
  access: { read: () => true, update: roles('finance') },
  hooks: { afterChange: [revalidateGlobal('pricing')] },
  fields: [
    { name: 'currency', type: 'select', defaultValue: DEFAULT_PRICING.currency, options: ['PLN', 'EUR'], admin: { description: { pl: 'Waluta cennika. Ceny ofert w innej walucie przeliczamy po kursie NBP.', en: 'Pricing currency.' } }, label: { pl: 'Waluta', en: 'Currency' } },
    {
      type: 'collapsible',
      label: { pl: 'Ogłoszenia', en: 'Listings' },
      fields: [
        { type: 'row', fields: [
          { name: 'listingStandard', type: 'number', min: 0, defaultValue: DEFAULT_PRICING.listingStandard, label: { pl: 'Pakiet Standard', en: 'Standard package' } },
          { name: 'listingPremium', type: 'number', min: 0, defaultValue: DEFAULT_PRICING.listingPremium, label: { pl: 'Pakiet Premium', en: 'Premium package' } },
          { name: 'listingDays', type: 'number', min: 1, defaultValue: DEFAULT_PRICING.listingDays, label: { pl: 'Okres ogłoszenia (dni)', en: 'Listing period (days)' } },
        ] },
        { name: 'brokerMonthly', type: 'number', min: 0, defaultValue: DEFAULT_PRICING.brokerMonthly, label: { pl: 'Abonament brokera / mies. (do 10 ogłoszeń)', en: 'Broker subscription / month' } },
      ],
    },
    {
      type: 'collapsible',
      label: { pl: 'Prowizja od sfinalizowanej sprzedaży', en: 'Success fee' },
      fields: [
        {
          name: 'tiers',
          type: 'array',
          minRows: 1,
          defaultValue: DEFAULT_PRICING.tiers,
          admin: {
            description: {
              pl: 'Progi działają jak podatek: stawka dotyczy tylko części ceny w danym przedziale. Ostatni próg zostaw bez górnej granicy.',
              en: 'Marginal tiers: each rate applies only to the part of the price within its band. Leave the last tier open-ended.',
            },
          },
          labels: { singular: { pl: 'Próg', en: 'Tier' }, plural: { pl: 'Progi', en: 'Tiers' } },
          label: { pl: 'Progi prowizji', en: 'Fee tiers' },
          fields: [
            { type: 'row', fields: [
              { name: 'upTo', type: 'number', min: 0, label: { pl: 'Do kwoty (puste = bez limitu)', en: 'Up to (empty = no limit)' } },
              { name: 'rate', type: 'number', min: 0, max: 100, required: true, label: { pl: 'Stawka %', en: 'Rate %' } },
            ] },
          ],
        },
        { type: 'row', fields: [
          { name: 'minimum', type: 'number', min: 0, defaultValue: DEFAULT_PRICING.minimum, label: { pl: 'Prowizja minimalna', en: 'Minimum fee' } },
          { name: 'protectionMonths', type: 'number', min: 0, defaultValue: DEFAULT_PRICING.protectionMonths, label: { pl: 'Okres ochronny (mies.)', en: 'Protection period (months)' }, admin: { description: { pl: 'Prowizja należy się także przy sprzedaży poza portalem kupującemu przedstawionemu przez portal w tym okresie.', en: 'Fee also due if the introduced buyer buys outside the platform within this period.' } } },
        ] },
      ],
    },
  ],
}
