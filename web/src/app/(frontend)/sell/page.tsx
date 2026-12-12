import Link from 'next/link'

import { getCurrentUser } from '@/lib/payload'
import { CURRENCIES, INDUSTRIES, SALE_REASONS } from '@/lib/options'
import { SellForm } from '../components/Forms'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Sell your business' }

export default async function SellPage() {
  const user = await getCurrentUser()
  return (
    <div className="shell narrow section">
      <h1>Sell your business</h1>
      <p className="lead">Retiring, relocating or moving on to something new? Reach buyers from all over the world who are looking for exactly your kind of business. Listing is free.</p>
      {user ? (
        <SellForm
          industries={INDUSTRIES.map((o) => ({ value: o.value, label: o.label.en }))}
          reasons={SALE_REASONS.map((o) => ({ value: o.value, label: o.label.en }))}
          currencies={CURRENCIES.map((c) => c.value)}
        />
      ) : (
        <div className="box">
          <p>Create a free seller account first. It takes a minute, and lets you edit your listing and answer buyers later.</p>
          <p>
            <Link href="/register?role=seller&next=/sell" className="button primary-dark">Create seller account</Link>{' '}
            <Link href="/login?next=/sell" className="button secondary">I already have an account</Link>
          </p>
        </div>
      )}
    </div>
  )
}
