import { BadgeCheck, Handshake, Megaphone, Star } from 'lucide-react'
import Link from 'next/link'

import { href, intlLocale } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { getPayloadClient } from '@/lib/payload'
import { commissionFor } from '@/lib/pricing'
import { loadPricing } from '@/lib/pricingServer'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t.pricing.title, description: t.pricing.lead }
}

export default async function PricingPage() {
  const { locale, t } = await getT()
  const P = t.pricing
  const pricing = await loadPricing(await getPayloadClient())
  const money = (v: number) =>
    new Intl.NumberFormat(intlLocale(locale), { style: 'currency', currency: pricing.currency, maximumFractionDigits: 0 }).format(v)
  const tiers = [...pricing.tiers].sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity))
  const examplePrice = pricing.currency === 'PLN' ? 400_000 : 100_000

  return (
    <div className="shell section pricing">
      <h1>{P.title}</h1>
      <p className="lead">{P.lead}</p>

      <h2>{P.listingsTitle}</h2>
      <div className="price-cards">
        <div className="box price-card">
          <h3 className="h3"><BadgeCheck aria-hidden size={20} /> {P.standard}</h3>
          <p className="price-big">{money(pricing.listingStandard)} <span className="muted">{P.perDays(pricing.listingDays)}</span></p>
          <p>{P.standardText}</p>
        </div>
        <div className="box price-card featured">
          <h3 className="h3"><Star aria-hidden size={20} /> {P.premium}</h3>
          <p className="price-big">{money(pricing.listingPremium)} <span className="muted">{P.perDays(pricing.listingDays)}</span></p>
          <p>{P.premiumText}</p>
        </div>
      </div>

      <h2><Handshake aria-hidden size={24} /> {P.successTitle}</h2>
      <p>{P.successLead}</p>
      <div className="table-wrap">
        <table className="data-table">
          <tbody>
            {tiers.map((tier, i) => {
              const from = i === 0 ? 0 : tiers[i - 1].upTo ?? 0
              return (
                <tr key={i}>
                  <th scope="row">{P.band(money(from), tier.upTo ? money(tier.upTo) : null)}</th>
                  <td>{new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 2 }).format(tier.rate)}%</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p>{P.minimum(money(pricing.minimum))} {P.example(money(examplePrice), money(commissionFor(examplePrice, null, pricing).amount))}</p>
      <p className="muted">{P.protection(pricing.protectionMonths)}</p>

      <div className="box price-broker">
        <h2 className="h3"><Megaphone aria-hidden size={20} /> {P.brokerTitle}</h2>
        <p>{P.brokerText(money(pricing.brokerMonthly))}</p>
      </div>
      <p>{P.custom} <Link href={href(locale, '/contact')}>{P.contact}</Link></p>
    </div>
  )
}
