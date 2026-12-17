import { redirect } from 'next/navigation'

import { pulsContext } from '@/lib/puls/server'
import { ForgotForm, LoginForm } from '../_components/Forms'
import { PulsLogo } from '../_components/PulsLogo'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Logowanie' }

export default async function PulsLogin({ searchParams }: { searchParams: Promise<{ 'nowe-haslo'?: string }> }) {
  const { user } = await pulsContext()
  if (user) redirect(user.codePending ? '/puls/kod?next=/puls' : '/puls')
  const forgot = Boolean((await searchParams)['nowe-haslo'])
  return (
    <main className="p-auth">
      <span className="p-brand">
        <PulsLogo />
        Puls Firmy
      </span>
      <div className="p-card">
        <h1 style={{ fontSize: 22, marginBottom: 4 }}>{forgot ? 'Nowe hasło' : 'Zaloguj się'}</h1>
        <p className="p-muted" style={{ marginTop: 0, marginBottom: 16 }}>{forgot ? 'Podaj e-mail konta w Pulsie. Wyślemy link do ustawienia nowego hasła.' : 'Koszty, przychody i rentowność Twojej firmy.'}</p>
        {forgot ? <ForgotForm /> : <LoginForm />}
      </div>
    </main>
  )
}
