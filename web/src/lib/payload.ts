import config from '@payload-config'
import { headers as getHeaders } from 'next/headers'
import { getPayload } from 'payload'

export const getPayloadClient = () => getPayload({ config })

export async function getCurrentUser() {
  const payload = await getPayloadClient()
  const { user } = await payload.auth({ headers: await getHeaders() })
  return user
}

export const formatPrice = (value?: number | null, currency?: string | null, locale: 'pl' | 'en' = 'pl') => {
  if (value == null) return locale === 'pl' ? 'Cena na zapytanie' : 'Price on request'
  try {
    return new Intl.NumberFormat(locale === 'pl' ? 'pl-PL' : 'en-GB', { style: 'currency', currency: currency || 'EUR', maximumFractionDigits: 0 }).format(value)
  } catch {
    return `${value} ${currency ?? ''}`
  }
}
