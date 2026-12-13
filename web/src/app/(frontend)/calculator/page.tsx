import { BadgeCheck, Clock, LockKeyhole, Target } from 'lucide-react'

import { getT } from '@/lib/locale'
import { EXPERIENCE, INVOLVEMENT, TIMELINE } from '@/collections/BuyerLeads'
import { BuyerCalculator } from '../components/BuyerCalculator'

export async function generateMetadata() {
  const { t } = await getT()
  return { title: t.calc.metaTitle, description: t.calc.lead }
}

export default async function CalculatorPage() {
  const { locale, t } = await getT()
  const benefits =
    locale === 'pl'
      ? [['Bez rejestracji', 'Wynik od razu, bez zakładania konta.'], ['Konkretne liczby', 'Maksymalna cena i minimalny zysk firmy.'], ['Dopasowane oferty', 'Pokazujemy firmy, które pasują do budżetu.'], ['3 minuty', 'Cztery krótkie kroki.']]
      : [['No sign-up', 'Get your result right away.'], ['Real numbers', 'Maximum price and minimum profit.'], ['Matching listings', 'Businesses that fit your budget.'], ['3 minutes', 'Four short steps.']]
  const icons = [LockKeyhole, Target, BadgeCheck, Clock]
  return (
    <div className="shell section">
      <div className="narrow-text">
        <h1>{t.calc.title}</h1>
        <p className="lead">{t.calc.lead}</p>
      </div>
      <ul className="sell-intro">
        {benefits.map(([title, text], i) => {
          const Icon = icons[i]
          return <li key={title}><Icon aria-hidden /><div><strong>{title}</strong><span>{text}</span></div></li>
        })}
      </ul>
      <BuyerCalculator locale={locale} experience={EXPERIENCE} involvement={INVOLVEMENT} timeline={TIMELINE} />
    </div>
  )
}
