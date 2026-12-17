/**
 * Dane demonstracyjne do lokalnego testu i podglądu.
 * Uruchom: SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=... pnpm payload run src/scripts/seed.ts
 */
import { getPayload } from 'payload'

import config from '../payload.config'
import { seedDemo, seedDemoCompany } from './demoData'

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

// Puls Firmy: osobne konto superadministratora Pulsu (SEED_PULS_ADMIN_EMAIL / SEED_PULS_ADMIN_PASSWORD)
const pulsEmail = process.env.SEED_PULS_ADMIN_EMAIL?.trim().toLowerCase()
const pulsPassword = process.env.SEED_PULS_ADMIN_PASSWORD
if (pulsEmail && pulsPassword) {
  const { hashPassword } = await import('../lib/puls/password')
  const found = await payload.find({ collection: 'puls-accounts', where: { email: { equals: pulsEmail } }, limit: 1, overrideAccess: true })
  const data = { superadmin: true, ...(await hashPassword(pulsPassword)) }
  if (found.docs[0]) await payload.update({ collection: 'puls-accounts', id: found.docs[0].id, data, overrideAccess: true })
  else await payload.create({ collection: 'puls-accounts', data: { email: pulsEmail, name: 'Admin Pulsu', ...data }, overrideAccess: true })
}

await seedDemo(payload, adminId)
await seedDemoCompany(payload)

payload.logger.info('Seed done')
process.exit(0)
