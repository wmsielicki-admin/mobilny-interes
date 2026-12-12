/**
 * Dane demonstracyjne (4 ogłoszenia PL/EN, kanały, kampania). Bezpieczne do ponownego
 * uruchomienia: pomija to, co już istnieje. Używane przez `pnpm seed` oraz przy starcie
 * aplikacji, gdy SEED_DEMO=true i baza nie ma jeszcze ogłoszeń.
 */
import path from 'path'
import type { Payload } from 'payload'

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
  }

  const ch = await payload.find({ collection: 'channels', limit: 1 })
  if (!ch.docs.length) {
    const linkedin = await payload.create({ collection: 'channels', data: { name: 'LinkedIn – company page', type: 'social', platform: 'linkedin', monthlyBudget: 0, active: true } })
    await payload.create({ collection: 'channels', data: { name: 'Meta Ads – expat groups', type: 'ads', platform: 'meta_ads', monthlyBudget: 300, active: true } })
    await payload.create({ collection: 'campaigns', data: { name: 'Launch – buyers relocating to Portugal', channel: linkedin.id, audience: 'buyers', status: 'planned', budget: 0, landingUrl: '/listings?country=PT' } })
  }
  payload.logger.info('Demo data ready')
}
