'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { FileSpreadsheet, LayoutDashboard, PencilLine, Settings, Wallet } from 'lucide-react'

export function FirmNav({ firmId }: { firmId: number }) {
  const path = usePathname()
  const params = useSearchParams()
  const m = params.get('m')
  const q = m ? `?m=${m}` : ''
  const base = `/puls/${firmId}`
  const items = [
    { href: base, label: 'Pulpit', icon: LayoutDashboard, keepMonth: true },
    { href: `${base}/dane`, label: 'Dane miesiąca', icon: PencilLine, keepMonth: true },
    { href: `${base}/wczytaj`, label: 'Wczytaj raport', icon: FileSpreadsheet, keepMonth: true },
    { href: `${base}/gotowka`, label: 'Gotówka', icon: Wallet, keepMonth: true },
    { href: `${base}/ustawienia`, label: 'Ustawienia', icon: Settings, keepMonth: false },
  ]
  return (
    <nav className="p-nav" aria-label="Sekcje">
      {items.map((it) => (
        <Link key={it.href} href={it.href + (it.keepMonth ? q : '')} aria-current={path === it.href ? 'page' : undefined}>
          <it.icon aria-hidden /> {it.label}
        </Link>
      ))}
    </nav>
  )
}
