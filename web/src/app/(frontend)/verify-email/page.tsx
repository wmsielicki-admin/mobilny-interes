import Link from 'next/link'

import { href } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { confirmEmailToken } from '@/lib/verifyEmailServer'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const { t } = await getT()
  // Adres zawiera jednorazowy token: nie indeksujemy i nie przekazujemy go dalej
  return { title: t.verify.title, robots: { index: false }, referrer: 'no-referrer' as const }
}

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { locale, t } = await getT()
  const { token } = await searchParams
  const ok = token ? await confirmEmailToken(token) : false
  return (
    <div className="shell narrow section">
      <h1>{t.verify.title}</h1>
      <div className="form">
        <p className={`alert ${ok ? 'ok' : 'error'}`} role={ok ? 'status' : 'alert'}>{ok ? t.verify.ok : t.verify.invalid}</p>
        <p><Link className="button primary" href={href(locale, '/account')}>{t.verify.toAccount}</Link></p>
      </div>
    </div>
  )
}
