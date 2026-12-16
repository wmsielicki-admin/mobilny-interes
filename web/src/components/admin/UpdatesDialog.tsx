'use client'

import { X } from 'lucide-react'
import { usePathname } from 'next/navigation'
import React, { useEffect, useRef, useState } from 'react'

import UpdatesPanel from './UpdatesPanel'

export const OPEN_UPDATES = 'mi:open-updates'

/** Otwiera okno aktualizacji z dowolnego miejsca panelu (na pulpicie przewija do listy). */
export const openUpdates = () => {
  const onDashboard = /^\/admin\/?$/.test(window.location.pathname)
  const panel = onDashboard ? document.getElementById('aktualizacje') : null
  if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' })
  else window.dispatchEvent(new Event(OPEN_UPDATES))
}

/** Okno z listą aktualizacji i „Wdróż” (tylko superadministrator), montowane w górnym pasku. */
export default function UpdatesDialog() {
  const ref = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const pathname = usePathname()

  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(OPEN_UPDATES, show)
    return () => window.removeEventListener(OPEN_UPDATES, show)
  }, [])
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  // Zamknij po przejściu na inną stronę
  useEffect(() => {
    if (ref.current?.open) ref.current.close()
  }, [pathname])

  return (
    <dialog ref={ref} className="mi-upddialog" onClose={() => setOpen(false)} aria-label="Aktualizacje strony">
      <button type="button" className="mi-upddialog__close" onClick={() => setOpen(false)} aria-label="Zamknij">
        <X size={20} aria-hidden />
      </button>
      {open && <UpdatesPanel />}
    </dialog>
  )
}
