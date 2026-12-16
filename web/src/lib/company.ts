import { cache } from 'react'

import type { CompanyInfo } from './legal'
import { getPayloadClient } from './payload'

/** Dane operatora serwisu (Ustawienia > Dane firmy oraz e-mail kontaktowy z Ustawień strony, jeśli brak osobnego e-maila ds. danych). */
export const getCompanyInfo = cache(async (): Promise<CompanyInfo> => {
  const payload = await getPayloadClient()
  const [company, site] = await Promise.all([
    payload.findGlobal({ slug: 'company-details', overrideAccess: true, depth: 0 }).catch(() => null),
    payload.findGlobal({ slug: 'site-settings', overrideAccess: true, depth: 0 }).catch(() => null),
  ])
  return {
    legalName: company?.legalName?.trim() || '',
    address: company?.address?.trim() || '',
    registrationNumber: company?.registrationNumber?.trim() || '',
    taxId: company?.taxId?.trim() || '',
    email: company?.privacyEmail?.trim() || site?.contactEmail?.trim() || company?.email?.trim() || '',
  }
})
