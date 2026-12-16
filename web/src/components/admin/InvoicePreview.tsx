'use client'

import { useAllFormFields, useDocumentInfo } from '@payloadcms/ui'
import { FileDown } from 'lucide-react'
import { reduceFieldsToValues } from 'payload/shared'
import React, { useEffect, useState } from 'react'

import { InvoiceDocument, type InvoiceCompany, type InvoiceCustomer, type InvoiceData } from '../invoice/InvoiceDocument'
import { ScaledPage } from '../invoice/ScaledPage'
import '../invoice/invoice.css'

type Media = { url?: string | null } | number | string | null | undefined

export const logoUrlOf = (logo: Media) => (logo && typeof logo === 'object' ? logo.url ?? null : null)

/** Dane firmy (sprzedawcy) z ustawień, z logo. */
export function useCompanyDetails() {
  const [company, setCompany] = useState<InvoiceCompany | null>(null)
  useEffect(() => {
    let alive = true
    fetch('/api/globals/company-details?depth=1', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: InvoiceCompany & { logo?: Media }) => alive && setCompany({ ...d, logoUrl: logoUrlOf(d.logo) }))
      .catch(() => alive && setCompany({}))
    return () => {
      alive = false
    }
  }, [])
  return company
}

function useCustomer(id: unknown) {
  const [loaded, setLoaded] = useState<{ key: string; data: InvoiceCustomer | null } | null>(null)
  const raw = id && typeof id === 'object' ? (id as { id?: unknown }).id : id
  const key = raw ? String(raw) : ''
  useEffect(() => {
    if (!key) return
    let alive = true
    fetch(`/api/contacts/${encodeURIComponent(key)}?depth=0`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && setLoaded({ key, data: d }))
      .catch(() => alive && setLoaded({ key, data: null }))
    return () => {
      alive = false
    }
  }, [key])
  return key && loaded?.key === key ? loaded.data : null
}

/** Przycisk „Do druku / PDF” w pasku bocznym faktury. */
export function InvoicePrintButton() {
  const { id } = useDocumentInfo()
  return (
    <div className="mi-inv-actions">
      <p className="mi-inv-actions__label">Wydruk</p>
      {id ? (
        <a className="mi-btn" href={`/print/invoice/${id}`} target="_blank" rel="noopener">
          <FileDown size={16} aria-hidden /> Otwórz do druku / PDF
        </a>
      ) : (
        <p className="mi-inv-actions__hint">Zapisz fakturę, żeby ją wydrukować albo zapisać jako PDF.</p>
      )}
      {id && <p className="mi-inv-actions__hint">Wersja do druku pokazuje ostatni zapis. Podgląd w zakładce „Podgląd” odświeża się na bieżąco.</p>}
    </div>
  )
}

/** Podgląd faktury na żywo, z niezapisanych pól formularza. */
export default function InvoicePreview() {
  const [fields] = useAllFormFields()
  const values = reduceFieldsToValues(fields, true) as InvoiceData & { customer?: unknown }
  const company = useCompanyDetails()
  const customer = useCustomer(values.customer)

  return (
    <div className="mi-inv-preview">
      <div className="mi-inv-preview__bar">
        <p>Tak będzie wyglądała faktura. Logo, dane firmy i stopkę zmienisz w Ustawienia → Dane firmy (do faktur).</p>
        <a className="mi-inv-preview__link" href="/admin/globals/company-details" target="_blank" rel="noopener">
          Edytuj logo i stopkę
        </a>
      </div>
      {company ? (
        <ScaledPage>
          <InvoiceDocument invoice={values} company={company} customer={customer} />
        </ScaledPage>
      ) : (
        <p className="mi-inv-preview__loading">Wczytywanie podglądu…</p>
      )}
    </div>
  )
}
