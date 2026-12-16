import { notFound } from 'next/navigation'

import { getCompanyInfo } from '@/lib/company'
import { intlLocale } from '@/lib/i18n'
import { legalDict } from '@/lib/i18nLegal'
import { isLegalSlug, legalDoc } from '@/lib/legalText'
import { getLocale } from '@/lib/locale'
import { getPayloadClient } from '@/lib/payload'
import { loadPricing } from '@/lib/pricingServer'

export const dynamic = 'force-dynamic'

async function load(slug: string) {
  if (!isLegalSlug(slug)) return null
  const [locale, company, pricing] = await Promise.all([getLocale(), getCompanyInfo(), getPayloadClient().then(loadPricing)])
  return { locale, company, doc: legalDoc(slug, locale, company, pricing) }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const r = await load((await params).slug)
  return r ? { title: r.doc.title } : {}
}

/** Polityka prywatności, regulamin i polityka cookies (/legal/privacy, /legal/terms, /legal/cookies). */
export default async function LegalPage({ params }: { params: Promise<{ slug: string }> }) {
  const r = await load((await params).slug)
  if (!r) notFound()
  const { doc, locale, company } = r
  const L = legalDict(locale)
  return (
    <article className="shell narrow section prose legal">
      <h1>{doc.title}</h1>
      <p className="muted">{L.page.updated} {new Date(doc.updated).toLocaleDateString(intlLocale(locale), { dateStyle: 'long' })}</p>
      {!company.legalName && <p className="alert">{L.page.draft}</p>}
      {doc.intro.map((p, i) => <p key={i}>{p}</p>)}
      {doc.sections.map((s) => (
        <section key={s.h}>
          <h2>{s.h}</h2>
          {s.p?.map((p, i) => <p key={i}>{p}</p>)}
          {s.list && <ul>{s.list.map((li, i) => <li key={i}>{li}</li>)}</ul>}
          {s.table && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr>{s.table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
                <tbody>{s.table.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </article>
  )
}
