'use client'

import { ArrowLeft, Printer } from 'lucide-react'
import React from 'react'

export function PrintBar({ id }: { id: string }) {
  return (
    <div className="mi-print__bar">
      <p>Wybierz „Zapisz jako PDF” w oknie drukowania, żeby pobrać plik.</p>
      <div className="mi-print__actions">
        <a className="mi-print__btn mi-print__btn--ghost" href={`/admin/collections/invoices/${id}`}>
          <ArrowLeft size={16} aria-hidden /> Wróć do faktury
        </a>
        <button type="button" className="mi-print__btn" onClick={() => window.print()}>
          <Printer size={16} aria-hidden /> Drukuj / zapisz PDF
        </button>
      </div>
    </div>
  )
}
