'use client'

import { useAllFormFields } from '@payloadcms/ui'
import { reduceFieldsToValues } from 'payload/shared'
import React, { useEffect, useState } from 'react'

import { InvoiceDocument, type InvoiceCompany, type InvoiceData } from '../invoice/InvoiceDocument'
import { ScaledPage } from '../invoice/ScaledPage'
import '../invoice/invoice.css'

const SAMPLE: InvoiceData = {
  number: 'FV/2026/0001',
  issueDate: new Date().toISOString(),
  saleDate: new Date().toISOString(),
  dueDate: new Date(Date.now() + 14 * 864e5).toISOString(),
  currency: 'EUR',
  paymentMethod: 'bank_transfer',
  status: 'issued',
  items: [
    { description: 'Buyer Pass, 12 miesięcy', quantity: 1, unitPrice: 290, vatRate: 18 },
    { description: 'Wyróżnienie ogłoszenia na 30 dni', quantity: 2, unitPrice: 49, vatRate: 18 },
  ],
}

/** Adres logo: obiekt z relacji albo samo id (świeżo wgrane w formularzu). */
function useLogoUrl(logo: unknown) {
  const [loaded, setLoaded] = useState<{ key: string; url: string | null } | null>(null)
  const direct = logo && typeof logo === 'object' ? ((logo as { url?: string }).url ?? null) : null
  const raw = logo && typeof logo === 'object' ? (logo as { id?: unknown }).id : logo
  const key = !direct && raw ? String(raw) : ''
  useEffect(() => {
    if (!key) return
    let alive = true
    fetch(`/api/media/${encodeURIComponent(key)}?depth=0`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && setLoaded({ key, url: d?.url ?? null }))
      .catch(() => alive && setLoaded({ key, url: null }))
    return () => {
      alive = false
    }
  }, [key])
  if (direct) return direct
  return key && loaded?.key === key ? loaded.url : null
}

/** Podgląd przykładowej faktury pod polami logo i stopki: zmiany widać od razu, przed zapisem. */
export default function CompanyInvoicePreview() {
  const [fields] = useAllFormFields()
  const values = reduceFieldsToValues(fields, true) as InvoiceCompany & { logo?: unknown }
  const logoUrl = useLogoUrl(values.logo)

  return (
    <div className="mi-inv-preview">
      <div className="mi-inv-preview__bar">
        <p>Podgląd na przykładowej fakturze. Zmiany widać od razu, a na fakturach pojawią się po zapisaniu.</p>
      </div>
      <ScaledPage>
        <InvoiceDocument
          invoice={SAMPLE}
          company={{ ...values, logoUrl }}
          customer={{ name: 'Przykładowy Klient Sp. z o.o.', address: 'ul. Przykładowa 1\n00-001 Warszawa', country: 'Polska', taxId: 'PL1234567890' }}
        />
      </ScaledPage>
    </div>
  )
}
