/**
 * Dane demonstracyjne do lokalnego testu i podglądu.
 * Uruchom: SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... pnpm payload run src/scripts/seed.ts
 */
import path from 'path'
import { getPayload } from 'payload'
import { fileURLToPath } from 'url'

import config from '../payload.config'

const payload = await getPayload({ config })

const email = process.env.SEED_ADMIN_EMAIL
const password = process.env.SEED_ADMIN_PASSWORD
let adminId: number | undefined
if (email && password) {
  const existing = await payload.find({ collection: 'users', where: { email: { equals: email } }, limit: 1 })
  adminId = existing.docs[0]?.id
  if (!adminId) {
    const admin = await payload.create({ collection: 'users', data: { email, password, name: 'Admin', roles: ['admin'] }, context: { trusted: true } })
    adminId = admin.id
  }
}

const publicDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/mi/businesses')
const demoImage = async (file: string, alt: string) => {
  const found = await payload.find({ collection: 'media', where: { alt: { equals: alt } }, limit: 1 })
  if (found.docs[0]) return found.docs[0].id
  const m = await payload.create({ collection: 'media', data: { alt, tags: ['listing'] }, filePath: path.join(publicDir, file) })
  return m.id
}

const demo = [
  { title: 'Family-run café with terrace in Lisbon old town', industry: 'hospitality', country: 'Portugal', city: 'Lisbon', askingPrice: 185000, annualRevenue: 310000, annualProfit: 62000, employees: 6, yearFounded: 2009, reasonForSale: 'succession', visaEligible: true, summary: 'Loyal local clientele and steady tourist flow. Owners retiring after 15 years, happy to train the new owner for 3 months.' },
  { title: 'Bicycle repair & rental shop near the Danube', industry: 'services', country: 'Austria', city: 'Vienna', askingPrice: 95000, annualRevenue: 180000, annualProfit: 41000, employees: 3, yearFounded: 2012, reasonForSale: 'relocation', visaEligible: false, summary: 'Owner relocating abroad. Strong Google reviews, rental fleet of 60 bikes included.' },
  { title: 'Boutique guesthouse (8 rooms) in Valencia region', industry: 'tourism', country: 'Spain', city: 'Dénia', askingPrice: 640000, annualRevenue: 270000, annualProfit: 98000, employees: 4, yearFounded: 2004, reasonForSale: 'succession', visaEligible: true, includesRealEstate: true, summary: 'Building included. High season fully booked, room to grow off-season with remote-worker packages.' },
  { title: 'Commercial cleaning company with 40 contracts', industry: 'services', country: 'United States', city: 'Tampa, FL', askingPrice: 420000, annualRevenue: 890000, annualProfit: 165000, employees: 22, yearFounded: 2011, reasonForSale: 'succession', visaEligible: true, summary: 'Recurring B2B contracts, manager in place. Suitable for an E-2 investor.' },
]

for (const [i, d] of demo.entries()) {
  const exists = await payload.find({ collection: 'listings', where: { title: { equals: d.title } }, limit: 1 })
  if (exists.docs.length) continue
  await payload.create({
    collection: 'listings',
    data: {
      ...d,
      currency: d.country === 'United States' ? 'USD' : 'EUR',
      status: 'published',
      featured: i === 0,
      owner: adminId,
      images: i === 0 ? [await demoImage('oferta-kawiarnia.webp', 'Café terrace (demo photo)')] : [],
    } as never,
    context: { trusted: true },
  })
}

const ch = await payload.find({ collection: 'channels', limit: 1 })
if (!ch.docs.length) {
  const linkedin = await payload.create({ collection: 'channels', data: { name: 'LinkedIn – company page', type: 'social', platform: 'linkedin', monthlyBudget: 0, active: true } })
  await payload.create({ collection: 'channels', data: { name: 'Meta Ads – expat groups', type: 'ads', platform: 'meta_ads', monthlyBudget: 300, active: true } })
  await payload.create({ collection: 'campaigns', data: { name: 'Launch – buyers relocating to Portugal', channel: linkedin.id, audience: 'buyers', status: 'planned', budget: 0, landingUrl: '/listings?country=Portugal' } })
}

payload.logger.info('Seed done')
process.exit(0)
