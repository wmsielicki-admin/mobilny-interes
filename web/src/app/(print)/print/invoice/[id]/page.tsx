import { headers as getHeaders } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import React from 'react'

import { hasRole } from '@/access/roles'
import { InvoiceDocument, type InvoiceCustomer } from '@/components/invoice/InvoiceDocument'
import { ScaledPage } from '@/components/invoice/ScaledPage'
import { getPayloadClient } from '@/lib/payload'
import { PrintBar } from './PrintBar'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

const loadInvoice = async (id: string) => {
  const payload = await getPayloadClient()
  const { user } = await payload.auth({ headers: await getHeaders() })
  if (!user) redirect(`/admin/login?redirect=${encodeURIComponent(`/print/invoice/${id}`)}`)
  if (!hasRole(user, 'finance')) notFound()
  // Dostęp sprawdza Payload, tak jak w panelu (overrideAccess: false)
  const invoice = await payload
    .findByID({ collection: 'invoices', id, depth: 0, user, overrideAccess: false })
    .catch(() => null)
  if (!invoice) notFound()
  const company = await payload.findGlobal({ slug: 'company-details', depth: 1, user, overrideAccess: false })
  // Nabywca: rola „finanse” nie przegląda CRM, ale dane nabywcy własnej faktury musi wydrukować
  const customerId = typeof invoice.customer === 'object' ? invoice.customer?.id : invoice.customer
  const customer = customerId
    ? await payload
        .findByID({ collection: 'contacts', id: customerId, depth: 0, overrideAccess: true, select: { name: true, address: true, country: true, taxId: true } })
        .catch(() => null)
    : null
  return { invoice, company, customer: customer as InvoiceCustomer | null }
}

export async function generateMetadata({ params }: Params) {
  const { id } = await params
  const { invoice } = await loadInvoice(id)
  // Nazwa pliku przy „Zapisz jako PDF” bierze się z tytułu strony
  return { title: `Faktura ${String(invoice.number ?? id).replace(/\//g, '-')}` }
}

export default async function InvoicePrintPage({ params }: Params) {
  const { id } = await params
  const { invoice, company, customer } = await loadInvoice(id)
  const logo = company.logo && typeof company.logo === 'object' ? company.logo.url : null

  return (
    <>
      <PrintBar id={String(invoice.id)} />
      <main className="mi-print__page">
        <ScaledPage>
          <InvoiceDocument invoice={invoice} company={{ ...company, logoUrl: logo }} customer={customer} />
        </ScaledPage>
      </main>
    </>
  )
}
