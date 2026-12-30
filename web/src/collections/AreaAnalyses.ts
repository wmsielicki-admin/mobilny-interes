import type { CollectionConfig } from 'payload'

/**
 * Zapisane dane okolicy ogłoszenia z OpenStreetMap (jeden wpis na ogłoszenie). Pisze i czyta je
 * tylko aplikacja (src/lib/area/service.ts), dlatego kolekcja jest ukryta i zamknięta dla API.
 * Środek mapy jest już przesunięty dla prywatności: dokładnego położenia firmy tu nie zapisujemy.
 */
export const AreaAnalyses: CollectionConfig = {
  slug: 'area-analyses',
  labels: { singular: { pl: 'Analiza okolicy', en: 'Area analysis' }, plural: { pl: 'Analizy okolicy', en: 'Area analyses' } },
  admin: { hidden: true },
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [
    // Zwykła liczba zamiast relacji: usunięcie ogłoszenia kasuje wpis hookiem w Listings
    { name: 'listingId', type: 'number', required: true, unique: true, index: true },
    { name: 'inputKey', type: 'text', required: true },
    { name: 'data', type: 'json', required: true },
    { name: 'fetchedAt', type: 'date', required: true },
  ],
}
