import Link from 'next/link'

import { href } from '@/lib/i18n'
import { getT } from '@/lib/locale'
import { ResetPasswordForm } from '../components/Forms'

export async function generateMetadata() {
  const { t } = await getT()
  // Adres zawiera jednorazowy token: nie indeksujemy i nie przekazujemy go dalej
  return { title: t.reset.title, robots: { index: false }, referrer: 'no-referrer' as const }
}

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { locale, t } = await getT()
  const { token } = await searchParams
  return (
    <div className="shell narrow section">
      <h1>{t.reset.title}</h1>
      {token ? (
        <ResetPasswordForm token={token} locale={locale} />
      ) : (
        <div className="form">
          <p className="alert error" role="alert">{t.forms.errors.resetToken}</p>
          <p className="muted"><Link href={href(locale, '/forgot-password')}>{t.forms.forgot}</Link></p>
        </div>
      )}
    </div>
  )
}
