import React from 'react'

import { computeInvoiceTotals, formatDate, formatIban, formatMoney, formatNumber, PAYMENT_METHODS, VAT_NOTES, type InvoiceItemInput } from '../../lib/invoice'

export type InvoiceCompany = {
  legalName?: string | null
  address?: string | null
  taxId?: string | null
  registrationNumber?: string | null
  email?: string | null
  phone?: string | null
  website?: string | null
  bankName?: string | null
  iban?: string | null
  bic?: string | null
  invoiceFooter?: string | null
  footerShowBank?: boolean | null
  footerShowContact?: boolean | null
  /** Adres logo; puste = logo Mobilny Interes. */
  logoUrl?: string | null
}

export type InvoiceCustomer = {
  name?: string | null
  address?: string | null
  country?: string | null
  taxId?: string | null
  email?: string | null
}

export type InvoiceData = {
  number?: string | null
  issueDate?: string | null
  saleDate?: string | null
  dueDate?: string | null
  currency?: string | null
  items?: InvoiceItemInput[] | null
  notes?: string | null
  vatTreatment?: string | null
  customerVatId?: string | null
  status?: string | null
  paymentMethod?: string | null
  paidAt?: string | null
}

export const DEFAULT_LOGO = '/mi/brand/logo.svg'

const STAMP: Record<string, string> = { draft: 'Szkic', cancelled: 'Anulowana', paid: 'Opłacona' }

const Lines = ({ text }: { text?: string | null }) => {
  const rows = (text ?? '').split('\n').map((r) => r.trim()).filter(Boolean)
  return (
    <>
      {rows.map((r, i) => (
        <span key={i} className="mi-inv__line">
          {r}
        </span>
      ))}
    </>
  )
}

const Label = ({ pl, en }: { pl: string; en: string }) => (
  <span className="mi-inv__label">
    {pl} <span className="mi-inv__label-en">/ {en}</span>
  </span>
)

/**
 * Faktura w formacie A4. Ten sam komponent rysuje podgląd w panelu (na żywo, z niezapisanych pól)
 * i wersję do druku / zapisu jako PDF, więc wygląd zawsze się zgadza.
 */
export function InvoiceDocument({ invoice, company, customer }: { invoice: InvoiceData; company: InvoiceCompany; customer?: InvoiceCustomer | null }) {
  const currency = invoice.currency || 'EUR'
  const totals = computeInvoiceTotals(invoice.items)
  const money = (n: number) => formatMoney(n, currency)
  const stamp = invoice.status ? STAMP[invoice.status] : undefined
  const showBank = company.footerShowBank !== false && Boolean(company.iban)
  const showContact = company.footerShowContact !== false && Boolean(company.email || company.phone || company.website)

  return (
    <article className="mi-inv" aria-label={`Faktura ${invoice.number ?? ''}`}>
      {stamp && <div className={`mi-inv__stamp mi-inv__stamp--${invoice.status}`}>{stamp}</div>}

      <header className="mi-inv__head">
        <div className="mi-inv__logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={company.logoUrl || DEFAULT_LOGO} alt={company.legalName || 'Logo'} />
        </div>
        <div className="mi-inv__title">
          <h1>
            Faktura <span className="mi-inv__label-en">/ Invoice</span>
          </h1>
          <p className="mi-inv__number">{invoice.number || 'FV/…/…'}</p>
          <dl className="mi-inv__dates">
            <div>
              <dt><Label pl="Data wystawienia" en="Issue date" /></dt>
              <dd>{formatDate(invoice.issueDate) || '—'}</dd>
            </div>
            {invoice.saleDate && (
              <div>
                <dt><Label pl="Data sprzedaży" en="Sale date" /></dt>
                <dd>{formatDate(invoice.saleDate)}</dd>
              </div>
            )}
            {invoice.dueDate && (
              <div>
                <dt><Label pl="Termin płatności" en="Due date" /></dt>
                <dd>{formatDate(invoice.dueDate)}</dd>
              </div>
            )}
          </dl>
        </div>
      </header>

      <section className="mi-inv__parties">
        <div className="mi-inv__party">
          <h2><Label pl="Sprzedawca" en="Seller" /></h2>
          <p className="mi-inv__party-name">{company.legalName || 'Uzupełnij dane firmy'}</p>
          <p><Lines text={company.address} /></p>
          {company.taxId && <p>VAT ID: {company.taxId}</p>}
          {company.registrationNumber && <p>Nr rej. / Reg. no.: {company.registrationNumber}</p>}
        </div>
        <div className="mi-inv__party">
          <h2><Label pl="Nabywca" en="Buyer" /></h2>
          <p className="mi-inv__party-name">{customer?.name || 'Wybierz nabywcę'}</p>
          <p><Lines text={customer?.address} /></p>
          {customer?.country && <p>{customer.country}</p>}
          {(invoice.customerVatId || customer?.taxId) && <p>VAT ID: {invoice.customerVatId || customer?.taxId}</p>}
        </div>
      </section>

      <div className="mi-inv__table-wrap">
        <table className="mi-inv__table">
          <thead>
            <tr>
              <th className="mi-inv__c-no">Lp.</th>
              <th className="mi-inv__c-desc"><Label pl="Opis" en="Description" /></th>
              <th className="mi-inv__num"><Label pl="Ilość" en="Qty" /></th>
              <th className="mi-inv__num"><Label pl="Cena netto" en="Unit net" /></th>
              <th className="mi-inv__num">VAT</th>
              <th className="mi-inv__num"><Label pl="Netto" en="Net" /></th>
              <th className="mi-inv__num"><Label pl="Brutto" en="Gross" /></th>
            </tr>
          </thead>
          <tbody>
            {totals.lines.length === 0 ? (
              <tr>
                <td colSpan={7} className="mi-inv__empty">Dodaj pozycje faktury</td>
              </tr>
            ) : (
              totals.lines.map((l, i) => (
                <tr key={i}>
                  <td className="mi-inv__c-no">{i + 1}</td>
                  <td className="mi-inv__c-desc">{l.description || '—'}</td>
                  <td className="mi-inv__num">{formatNumber(l.quantity)}</td>
                  <td className="mi-inv__num">{money(l.unitPrice)}</td>
                  <td className="mi-inv__num">{formatNumber(l.vatRate)}%</td>
                  <td className="mi-inv__num">{money(l.lineNet)}</td>
                  <td className="mi-inv__num">{money(l.lineGross)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <section className="mi-inv__summary">
        <div className="mi-inv__pay">
          {invoice.paymentMethod && (
            <p>
              <Label pl="Sposób zapłaty" en="Payment method" />
              <span className="mi-inv__value">{PAYMENT_METHODS[invoice.paymentMethod] ?? invoice.paymentMethod}</span>
            </p>
          )}
          {company.iban && (
            <p>
              <Label pl="Rachunek" en="Bank account" />
              <span className="mi-inv__value mi-inv__mono">{formatIban(company.iban)}</span>
              {(company.bankName || company.bic) && (
                <span className="mi-inv__muted">{[company.bankName, company.bic && `BIC ${company.bic}`].filter(Boolean).join(' · ')}</span>
              )}
            </p>
          )}
          {invoice.number && company.iban && invoice.status !== 'paid' && (
            <p>
              <Label pl="Tytuł przelewu" en="Payment reference" />
              <span className="mi-inv__value">{invoice.number}</span>
            </p>
          )}
          {invoice.status === 'paid' && invoice.paidAt && (
            <p>
              <Label pl="Zapłacono" en="Paid on" />
              <span className="mi-inv__value">{formatDate(invoice.paidAt)}</span>
            </p>
          )}
        </div>
        <table className="mi-inv__totals">
          <tbody>
            {totals.vatGroups.length > 1 &&
              totals.vatGroups.map((g) => (
                <tr key={g.rate} className="mi-inv__muted">
                  <th>VAT {formatNumber(g.rate)}%</th>
                  <td>{money(g.net)} + {money(g.vat)}</td>
                </tr>
              ))}
            <tr>
              <th><Label pl="Razem netto" en="Total net" /></th>
              <td>{money(totals.totalNet)}</td>
            </tr>
            <tr>
              <th>VAT</th>
              <td>{money(totals.totalVat)}</td>
            </tr>
            <tr className="mi-inv__grand">
              <th><Label pl="Do zapłaty" en="Total due" /></th>
              <td>{money(totals.totalGross)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      {invoice.vatTreatment && VAT_NOTES[invoice.vatTreatment] && (
        <section className="mi-inv__notes">
          <p>{VAT_NOTES[invoice.vatTreatment]}</p>
        </section>
      )}

      {invoice.notes && (
        <section className="mi-inv__notes">
          <h2><Label pl="Uwagi" en="Notes" /></h2>
          <p><Lines text={invoice.notes} /></p>
        </section>
      )}

      <footer className="mi-inv__foot">
        {company.invoiceFooter && (
          <p className="mi-inv__foot-text">
            <Lines text={company.invoiceFooter} />
          </p>
        )}
        <div className="mi-inv__foot-cols">
          <p>
            <strong>{company.legalName}</strong>
            {company.taxId && <span className="mi-inv__line">VAT ID {company.taxId}</span>}
          </p>
          {showContact && (
            <p>
              {company.email && <span className="mi-inv__line">{company.email}</span>}
              {company.phone && <span className="mi-inv__line">{company.phone}</span>}
              {company.website && <span className="mi-inv__line">{company.website}</span>}
            </p>
          )}
          {showBank && (
            <p>
              {company.bankName && <span className="mi-inv__line">{company.bankName}</span>}
              <span className="mi-inv__line mi-inv__mono">{formatIban(company.iban)}</span>
              {company.bic && <span className="mi-inv__line">BIC {company.bic}</span>}
            </p>
          )}
        </div>
      </footer>
    </article>
  )
}
