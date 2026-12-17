import Link from 'next/link'
import { LogOut, ShieldCheck } from 'lucide-react'

import { pulsLogoutAction } from '../actions'
import { FirmNav } from './FirmNav'
import { PulsLogo } from './PulsLogo'

/** Górny pasek Pulsu: marka, nazwa firmy, zakładki firmy i wylogowanie. */
export function Top({ firm, firmCount = 1 }: { firm?: { id: number; name: string }; firmCount?: number }) {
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
