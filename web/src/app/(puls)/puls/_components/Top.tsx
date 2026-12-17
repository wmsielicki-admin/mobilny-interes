import Link from 'next/link'
import { LogOut, ShieldCheck, Type } from 'lucide-react'

import { pulsContext } from '@/lib/puls/server'

import { pulsLogoutAction } from '../actions'
import { FirmNav } from './FirmNav'
import { PulsLogo } from './PulsLogo'

/** Górny pasek Pulsu: marka, nazwa firmy, zakładki firmy i wylogowanie. */
export async function Top({ firm, firmCount = 1 }: { firm?: { id: number; name: string }; firmCount?: number }) {
  // Teksty Pulsu: tylko administrator platformy
  const { admin } = await pulsContext()
  return (
    <header className="p-top">
      <div className="shell p-top-in">
        <Link href="/puls" className="p-brand">
          <PulsLogo />
          Puls Firmy
        </Link>
        {firm && (
          <span className="p-firm">
            {firmCount > 1 ? <Link href="/puls">{firm.name}</Link> : firm.name}
          </span>
        )}
        {firm ? <FirmNav firmId={firm.id} /> : <span style={{ marginLeft: 'auto' }} />}
        {admin && (
          <Link href="/puls/teksty" className="p-sec" title="Teksty Pulsu (zmiana napisów na ekranach)" aria-label="Teksty Pulsu">
            <Type size={16} aria-hidden /> <span>Teksty</span>
          </Link>
        )}
        <Link href="/puls/bezpieczenstwo" className="p-sec" title="Bezpieczeństwo konta (kod logowania)" aria-label="Bezpieczeństwo konta">
          <ShieldCheck size={16} aria-hidden /> <span>Bezpieczeństwo</span>
        </Link>
        <form action={pulsLogoutAction}>
          <button className="p-logout" type="submit" title="Wyloguj">
            <LogOut size={16} aria-hidden /> <span>Wyloguj</span>
          </button>
        </form>
      </div>
    </header>
  )
}
