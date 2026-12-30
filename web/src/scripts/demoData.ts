import { completenessOf } from '../lib/completeness'
/**
 * Dane demonstracyjne (4 ogłoszenia PL/EN, kanały, kampania). Bezpieczne do ponownego
 * uruchomienia: pomija to, co już istnieje. Używane przez `pnpm seed` oraz przy starcie
 * aplikacji, gdy SEED_DEMO=true i baza nie ma jeszcze ogłoszeń.
 */
import path from 'path'
import type { Payload } from 'payload'

import { DEMO_TITLES } from '../lib/demoListings'

// Szczegóły dodane później (wyniki z lat, koszty, lokal, przekazanie). Uzupełniane też w istniejących ofertach demo.
const DEMO_DETAILS: Record<(typeof DEMO_TITLES)[number], { data: Record<string, unknown>; text: { pl: Record<string, string>; en: Record<string, string> } }> = {
  'Rodzinna kawiarnia z tarasem na starówce Lizbony': {
    data: {
      financialHistory: [{ year: 2025, revenue: 310000, profit: 62000 }, { year: 2024, revenue: 296000, profit: 57000 }, { year: 2023, revenue: 281000, profit: 52000 }],
      rentMonthly: 3200, utilitiesMonthly: 900, otherCostsMonthly: 600, legalForm: 'llc', dealType: 'shares',
      premisesType: 'leased', premisesArea: 140, leaseUntil: '2031-06-01T00:00:00.000Z', handoverWeeks: 12,
      documents: ['financials', 'tax', 'lease', 'licences', 'equipment'],
    },
    text: {
      pl: { equipment: 'Ekspres La Marzocco (2022), 38 miejsc w środku i 24 na tarasie, kuchnia z wyciągiem, chłodnie, kasa fiskalna i system rezerwacji.', customerBase: 'Około 60% to stali klienci z okolicy, reszta to turyści. Catering dla 3 biur w sąsiedztwie i sprzedaż przez aplikacje z dostawą.' },
      en: { equipment: 'La Marzocco espresso machine (2022), 38 seats inside and 24 on the terrace, kitchen with extraction, cold rooms, till and booking system.', customerBase: 'About 60% local regulars, the rest tourists. Catering for 3 nearby offices and sales via delivery apps.' },
    },
  },
  'Serwis i wypożyczalnia rowerów nad Dunajem': {
    data: {
      financialHistory: [{ year: 2025, revenue: 180000, profit: 41000 }, { year: 2024, revenue: 171000, profit: 38500 }, { year: 2023, revenue: 158000, profit: 33000 }],
      rentMonthly: 2100, utilitiesMonthly: 350, otherCostsMonthly: 450, legalForm: 'sole', dealType: 'assets',
      premisesType: 'leased', premisesArea: 220, leaseUntil: '2029-03-01T00:00:00.000Z', handoverWeeks: 6,
      documents: ['financials', 'tax', 'lease', 'equipment'],
    },
    text: {
      pl: { equipment: '60 rowerów (w tym 18 elektrycznych), warsztat z 3 stanowiskami, system rezerwacji online, samochód dostawczy z przyczepą.', customerBase: 'Turyści w sezonie od kwietnia do października, mieszkańcy w serwisie przez cały rok, umowy z 4 hotelami.' },
      en: { equipment: '60 bikes (18 of them electric), workshop with 3 stations, online booking system, delivery van with trailer.', customerBase: 'Tourists from April to October, locals for servicing all year round, contracts with 4 hotels.' },
    },
  },
  'Butikowy pensjonat (8 pokoi) w regionie Walencji': {
    data: {
      financialHistory: [{ year: 2025, revenue: 270000, profit: 98000 }, { year: 2024, revenue: 258000, profit: 91000 }, { year: 2023, revenue: 236000, profit: 80000 }],
      utilitiesMonthly: 2400, otherCostsMonthly: 1500, legalForm: 'llc', dealType: 'shares',
      premisesType: 'owned', premisesArea: 480, handoverWeeks: 8,
      documents: ['financials', 'tax', 'bank', 'licences', 'equipment', 'contracts'],
    },
    text: {
      pl: { equipment: '8 umeblowanych pokoi z łazienkami, sala śniadaniowa, basen, ogród 300 m², parking na 6 aut, strona z rezerwacjami bezpośrednimi.', customerBase: 'Około 45% rezerwacji bezpośrednich, reszta przez portale rezerwacyjne. Średnia ocena 9,3/10 z ponad 900 opinii.' },
      en: { equipment: '8 furnished en-suite rooms, breakfast room, pool, 300 m² garden, parking for 6 cars, website with direct bookings.', customerBase: 'About 45% direct bookings, the rest via booking portals. Average rating 9.3/10 from over 900 reviews.' },
    },
  },
  'Warsztat samochodowy z dwoma stanowiskami': {
    data: {
      financialHistory: [{ year: 2025, revenue: 420000, profit: 88000 }, { year: 2024, revenue: 405000, profit: 84000 }, { year: 2023, revenue: 389000, profit: 79000 }],
      rentMonthly: 4200, utilitiesMonthly: 1100, otherCostsMonthly: 1300, legalForm: 'llc', dealType: 'shares',
      premisesType: 'leased', premisesArea: 380, leaseUntil: '2033-12-01T00:00:00.000Z', handoverWeeks: 12,
      documents: ['financials', 'tax', 'bank', 'lease', 'equipment', 'contracts'],
    },
    text: {
      pl: { equipment: '2 podnośniki (modernizacja 2023), stanowisko diagnostyczne, geometria kół, magazyn opon na 400 kompletów, zapas części.', customerBase: 'Stałe umowy z 3 firmami flotowymi (około 40% obrotu) i ponad 900 klientów indywidualnych w bazie.' },
      en: { equipment: '2 lifts (upgraded 2023), diagnostic station, wheel alignment, tyre storage for 400 sets, parts stock.', customerBase: 'Ongoing contracts with 3 fleet operators (about 40% of turnover) and over 900 private customers on file.' },
    },
  },
}
const addDetails = async (payload: Payload, id: number, title: string) => {
  const d = DEMO_DETAILS[title as (typeof DEMO_TITLES)[number]]
  if (!d) return
  await payload.update({ collection: 'listings', id, locale: 'pl', data: { ...d.data, ...d.text.pl } as never, context: { trusted: true } })
  await payload.update({ collection: 'listings', id, locale: 'en', data: d.text.en as never, context: { trusted: true } })
}

/** Uzupełnia szczegóły w istniejących ofertach demo (bez nadpisywania tego, co ktoś już wpisał). */
export async function enrichDemoListings(payload: Payload) {
  for (const title of Object.keys(DEMO_DETAILS)) {
    const res = await payload.find({ collection: 'listings', where: { title: { equals: title } }, limit: 1, locale: 'pl', depth: 0 })
    const doc = res.docs[0]
    if (doc && !doc.financialHistory?.length) await addDetails(payload, doc.id, title)
  }
}

export async function seedDemo(payload: Payload, adminId?: number) {
  // Aplikacja zawsze startuje z katalogu web/, także po zbudowaniu.
  const publicDir = path.resolve(process.cwd(), 'public/mi/businesses')
  const demoImage = async (file: string, alt: string) => {
    const found = await payload.find({ collection: 'media', where: { alt: { equals: alt } }, limit: 1 })
    if (found.docs[0]) return found.docs[0].id
    try {
      const m = await payload.create({ collection: 'media', data: { alt, tags: ['listing'] }, filePath: path.join(publicDir, file) })
      return m.id
    } catch (err) {
      // Brak pliku lub magazynu nie może blokować startu: ogłoszenie dostanie zdjęcie branży.
      payload.logger.warn({ err }, `Demo image skipped: ${file}`)
      return undefined
    }
  }

  const demo = [
    {
      pl: { title: 'Rodzinna kawiarnia z tarasem na starówce Lizbony', summary: 'Stali klienci z okolicy i stały ruch turystów. Właściciele po 15 latach przechodzą na emeryturę i chętnie przez 3 miesiące wdrożą nowego właściciela.' },
      en: { title: 'Family-run café with terrace in Lisbon old town', summary: 'Loyal local clientele and steady tourist flow. Owners retiring after 15 years, happy to train the new owner for 3 months.' },
      industry: 'hospitality', country: 'PT', city: { pl: 'Lizbona', en: 'Lisbon' }, employeeCostsMonthly: 9800, askingPrice: 185000, annualRevenue: 310000, annualProfit: 62000, employees: 6, yearFounded: 2009, reasonForSale: 'succession', visaEligible: true,
    },
    {
      pl: { title: 'Serwis i wypożyczalnia rowerów nad Dunajem', summary: 'Właściciel wyjeżdża za granicę. Świetne opinie w Google, w cenie flota 60 rowerów.' },
      en: { title: 'Bicycle repair & rental shop near the Danube', summary: 'Owner relocating abroad. Strong Google reviews, rental fleet of 60 bikes included.' },
      industry: 'services', country: 'AT', city: { pl: 'Wiedeń', en: 'Vienna' }, employeeCostsMonthly: 7600, askingPrice: 95000, annualRevenue: 180000, annualProfit: 41000, employees: 3, yearFounded: 2012, reasonForSale: 'relocation', visaEligible: false,
    },
    {
      pl: { title: 'Butikowy pensjonat (8 pokoi) w regionie Walencji', summary: 'Budynek w cenie. W sezonie pełne obłożenie, potencjał poza sezonem z ofertą dla osób pracujących zdalnie.' },
      en: { title: 'Boutique guesthouse (8 rooms) in Valencia region', summary: 'Building included. High season fully booked, room to grow off-season with remote-worker packages.' },
      industry: 'tourism', country: 'ES', city: { pl: 'Dénia', en: 'Dénia' }, employeeCostsMonthly: 8400, askingPrice: 640000, annualRevenue: 270000, annualProfit: 98000, employees: 4, yearFounded: 2004, reasonForSale: 'succession', visaEligible: true, includesRealEstate: true,
    },
    {
      pl: { title: 'Warsztat samochodowy z dwoma stanowiskami', summary: 'Stała baza klientów flotowych, sprzęt po modernizacji w 2023 roku. Właściciel przechodzi na emeryturę.' },
      en: { title: 'Car repair workshop with two service bays', summary: 'Steady fleet customers, equipment upgraded in 2023. Owner is retiring.' },
      industry: 'automotive', country: 'DE', city: { pl: 'Monachium', en: 'Munich' }, employeeCostsMonthly: 16500, askingPrice: 240000, annualRevenue: 420000, annualProfit: 88000, employees: 5, yearFounded: 1998, reasonForSale: 'succession', visaEligible: true,
    },
  ]


  for (const [i, d] of demo.entries()) {
    const { pl, en, city, ...rest } = d
    const exists = await payload.find({ collection: 'listings', where: { 'title': { equals: pl.title } }, limit: 1, locale: 'pl' })
    if (exists.docs.length) continue
    const cover = i === 0 ? await demoImage('oferta-kawiarnia.webp', 'Kawiarnia z tarasem (zdjęcie demonstracyjne)') : undefined
    const created = await payload.create({
      collection: 'listings',
      locale: 'pl',
      data: {
        ...rest,
        ...pl,
        city: city.pl,
        currency: 'EUR',
        status: 'published',
        featured: i === 0,
        owner: adminId,
        images: cover ? [cover] : [],
      } as never,
      context: { trusted: true },
    })
    await payload.update({ collection: 'listings', id: created.id, locale: 'en', data: { ...en, city: city.en }, context: { trusted: true } })
    await addDetails(payload, created.id, pl.title)
  }

  const ch = await payload.find({ collection: 'channels', limit: 1 })
  if (!ch.docs.length) {
    const linkedin = await payload.create({ collection: 'channels', data: { name: 'LinkedIn – company page', type: 'social', platform: 'linkedin', monthlyBudget: 0, active: true } })
    await payload.create({ collection: 'channels', data: { name: 'Meta Ads – expat groups', type: 'ads', platform: 'meta_ads', monthlyBudget: 300, active: true } })
    await payload.create({ collection: 'campaigns', data: { name: 'Launch – buyers relocating to Portugal', channel: linkedin.id, audience: 'buyers', status: 'planned', budget: 0, landingUrl: '/listings?country=PT' } })
  }
  payload.logger.info('Demo data ready')
}

/** Ogłoszenia bez wyliczonej kompletności (sprzed tej funkcji) dostają ją przy starcie. */
export async function backfillCompleteness(payload: Payload) {
  const res = await payload.find({ collection: 'listings', where: { completeness: { exists: false } }, limit: 200, depth: 0, overrideAccess: true })
  for (const doc of res.docs) {
    // Zapis bezpośrednio w bazie: bez walidacji i hooków (starsze ogłoszenia mogą nie mieć wszystkich pól)
    await payload.db.updateOne({ collection: 'listings', id: doc.id, data: { completeness: completenessOf(doc) } })
  }
}

/**
 * Przykładowe dane firmy na fakturach (tylko gdy pole „Pełna nazwa” jest puste), żeby podgląd
 * i wydruk wyglądały jak gotowa faktura. Prawdziwe dane wpisuje się w Ustawienia → Dane firmy;
 * wtedy ta funkcja już niczego nie zmienia.
 */
export async function seedDemoCompany(payload: Payload) {
  const current = await payload.findGlobal({ slug: 'company-details', overrideAccess: true, depth: 0 })
  if (current.legalName?.trim()) return
  await payload.updateGlobal({
    slug: 'company-details',
    overrideAccess: true,
    data: {
      legalName: 'Mobilny Interes Ltd (dane przykładowe)',
      address: 'Triq il-Kbira 12\nSliema SLM 1234, Malta',
      taxId: 'MT00000000',
      registrationNumber: 'C 00000',
      email: 'faktury@mobilny-interes.com',
      phone: '+356 2000 0000',
      website: 'mobilny-interes.com',
      bankName: 'Bank przykładowy',
      iban: 'MT84MALT011000012345MTLCAST001S',
      bic: 'MALTMTMT',
      invoiceFooter:
        'Dziękujemy za współpracę. / Thank you for your business.\nDANE PRZYKŁADOWE: prawdziwe dane firmy zostaną uzupełnione przed wystawieniem pierwszej faktury.',
    },
  })
  payload.logger.info('Company details: example data filled in')
}
