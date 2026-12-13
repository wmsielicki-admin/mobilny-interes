import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Zgodność prawna (RODO, ePrivacy, DSA): wersja dokumentów, zgody na cookies, dane firmy, link wypisu.
 * Uwaga: treści dokumentów są w src/lib/legalText.ts i wymagają zatwierdzenia przez prawnika.
 */

export { LEGAL_VERSION } from './consent'

/** Dane operatora serwisu pokazywane w stopce i w dokumentach. */
export type CompanyInfo = {
  legalName: string
  address: string
  registrationNumber: string
  taxId: string
  email: string
}

const secret = () => process.env.PAYLOAD_SECRET || process.env.DATABASE_URL || 'mobilny-interes'

/** Podpis linku wypisu z marketingu: kontakt nie musi się logować, a link nie da się podrobić. */
export const unsubscribeToken = (contactId: number | string, email: string) =>
  createHmac('sha256', secret()).update(`unsubscribe:${contactId}:${email.trim().toLowerCase()}`).digest('base64url').slice(0, 32)

export const verifyUnsubscribeToken = (contactId: number | string, email: string, token: string) => {
  const expected = Buffer.from(unsubscribeToken(contactId, email))
  const given = Buffer.from(String(token))
  return expected.length === given.length && timingSafeEqual(expected, given)
}

export const unsubscribeUrl = (contactId: number | string, email: string) => {
  const site = process.env.NEXT_PUBLIC_SERVER_URL || 'https://mobilny-interes.com'
  return `${site}/unsubscribe?c=${contactId}&t=${unsubscribeToken(contactId, email)}`
}
