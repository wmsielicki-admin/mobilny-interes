import { SetPasswordForm } from '../_components/Forms'
import { PulsLogo } from '../_components/PulsLogo'

export const dynamic = 'force-dynamic'
// Adres zawiera jednorazowy token: nie indeksujemy i nie przekazujemy go dalej
export const metadata = { title: 'Ustaw hasło', referrer: 'no-referrer' }

export default async function PulsSetPassword({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams
  return (
    <main className="p-auth">
      <span className="p-brand">
        <PulsLogo />
        Puls Firmy
      </span>
      <div className="p-card">
        <h1 style={{ fontSize: 22, marginBottom: 16 }}>Ustaw hasło</h1>
        {token ? <SetPasswordForm token={token} /> : <p className="p-msg err">Brak kodu w linku. Otwórz link z wiadomości jeszcze raz.</p>}
      </div>
    </main>
  )
}
