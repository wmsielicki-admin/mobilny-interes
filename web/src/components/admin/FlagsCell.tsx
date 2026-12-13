'use client'
import type { DefaultCellComponentProps } from 'payload'
import { TriangleAlert } from 'lucide-react'
import React from 'react'

const SHORT: Record<string, string> = {
  duplicate_photos: 'Powtórzone zdjęcia',
  duplicate_text: 'Powtórzony tekst',
  reported: 'Zgłoszone',
  invalid_tax_id: 'Błędny NIP',
}

/** Sygnały ostrzegawcze jako czerwone plakietki; brak = „OK”. */
export default function FlagsCell({ cellData }: DefaultCellComponentProps) {
  const flags = Array.isArray(cellData) ? (cellData as string[]) : []
  if (!flags.length) return <span className="mi-pill mi-pill--ok">OK</span>
  return (
    <span className="mi-flags">
      {flags.map((f) => (
        <span key={f} className="mi-pill mi-pill--bad"><TriangleAlert size={12} aria-hidden /> {SHORT[f] ?? f}</span>
      ))}
    </span>
  )
}
