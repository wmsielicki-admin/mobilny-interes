import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/lib/payload'
import { LoginForm } from '../_components/Forms'
import { PulsLogo } from '../_components/PulsLogo'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Logowanie' }

export default async function PulsLogin() {
  if (await getCurrentUser()) redirect('/puls')
  return (
    <main className="p-auth">
      <span className="p-brand">
        <PulsLogo />
        Puls Firmy
      </span>
      <div className="p-card">
        <h1 style={{ fontSize: 22, marginBottom: 4 }}>Zaloguj się</h1>
        <p className="p-muted" style={{ marginTop: 0, marginBottom: 16 }}>Koszty, przychody i rentowność Twojej firmy.</p>
        <LoginForm />
      </div>
    </main>
  )
}
