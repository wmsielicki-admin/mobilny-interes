import { BadgeCheck, Clock, Gift, LockKeyhole } from 'lucide-react'
import { headers } from 'next/headers'
import Link from 'next/link'

import { href } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { getCurrentUser } from '@/lib/payload'
import { CURRENCIES, INDUSTRIES, SALE_REASONS } from '@/lib/options'
import { areaVisible } from '@/lib/testSite'
import { SellWizard } from '../components/SellWizard'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t.sell.title }
}

export default async function SellPage() {
  const { locale, t } = await getT()
  const user = await getCurrentUser()
  const sellPath = href(locale, '/sell')
  return (
    <div className="shell section">
      <div className="narrow-text">
        <h1>{t.sell.title}</h1>
        <p className="lead">{t.sell.lead}</p>
        <p><Link href={href(locale, '/how-we-verify')} className="text-link">{locale === 'pl' ? 'Jak sprawdzamy ogłoszenia przed publikacją' : 'How we check listings before publishing'}</Link></p>
      </div>
      <ul className="sell-intro">
        {t.sell.benefits.map((b, i) => {
          const Icon = [Gift, LockKeyhole, BadgeCheck, Clock][i]
          return <li key={b.title}><Icon aria-hidden /><div><strong>{b.title}</strong><span>{b.text}</span></div></li>
        })}
      </ul>
      {user ? (
        <SellWizard
          locale={locale}
          industries={INDUSTRIES.map((o) => ({ value: o.value, label: o.label[locale] }))}
          reasons={SALE_REASONS.map((o) => ({ value: o.value, label: o.label[locale] }))}
          currencies={CURRENCIES.map((c) => c.value)}
          showArea={areaVisible(await headers())}
        />
      ) : (
        <div className="box">
          <p>{t.sell.needAccount}</p>
          <div className="actions">
            <Link href={href(locale, `/register?role=seller&next=${encodeURIComponent(sellPath)}`)} className="button primary-dark">{t.sell.createAccount}</Link>
            <Link href={href(locale, `/login?next=${encodeURIComponent(sellPath)}`)} className="button secondary">{t.sell.haveAccount}</Link>
          </div>
        </div>
      )}
    </div>
  )
}
