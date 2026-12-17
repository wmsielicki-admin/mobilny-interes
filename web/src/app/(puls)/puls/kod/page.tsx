import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/lib/payload'
import { needsPulsCode } from '@/lib/puls/server'
import { safeNext } from '../_components/safeNext'
import { CodeForm } from '../_components/TwoFactor'
import { PulsLogo } from '../_components/PulsLogo'
import { pulsLogoutAction } from '../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Kod logowania' }

/** Drugi krok logowania do Pulsu: kod z aplikacji z hasłami albo kod zapasowy. */
export default async function PulsCode({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getCurrentUser()
  const next = safeNext((await searchParams).next)
  if (!user) redirect('/puls/logowanie')
  if (!needsPulsCode(user as never)) redirect(next)
  return (
    <main className="p-auth">
      <span className="p-brand">
        <PulsLogo />
        Puls Firmy
      </span>
      <div className="p-card">
        <h1 style={{ fontSize: 22, marginBottom: 4 }}>Kod logowania</h1>
        <p className="p-muted" style={{ marginTop: 0, marginBottom: 16 }}>
          Wpisz 6-cyfrowy kod „Puls Firmy” z aplikacji z hasłami (np. Hasła na iPhonie, Menedżer haseł Google, Google Authenticator).
        </p>
        <CodeForm next={next} />
        <form action={pulsLogoutAction} style={{ marginTop: 14 }}>
          <button type="submit" className="p-btn small">Zaloguj się na inne konto</button>
        </form>
      </div>
    </main>
  )
}
