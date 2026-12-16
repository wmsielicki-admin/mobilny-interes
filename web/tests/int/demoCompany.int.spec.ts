import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { seedDemoCompany } from '@/scripts/demoData'

let payload: Payload

beforeAll(async () => {
  payload = await getPayload({ config })
})

describe('example company details', () => {
  it('fills empty company details once and never overwrites real data', async () => {
    await payload.updateGlobal({ slug: 'company-details', overrideAccess: true, data: { legalName: '', invoiceFooter: '' } })
    await seedDemoCompany(payload)
    const filled = await payload.findGlobal({ slug: 'company-details', overrideAccess: true })
    expect(filled.legalName).toContain('dane przykładowe')
    expect(filled.invoiceFooter).toContain('DANE PRZYKŁADOWE')

    await payload.updateGlobal({ slug: 'company-details', overrideAccess: true, data: { legalName: 'Prawdziwa Firma Sp. z o.o.' } })
    await seedDemoCompany(payload)
    const real = await payload.findGlobal({ slug: 'company-details', overrideAccess: true })
    expect(real.legalName).toBe('Prawdziwa Firma Sp. z o.o.')
  })
})
