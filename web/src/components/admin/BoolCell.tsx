'use client'
import type { DefaultCellComponentProps } from 'payload'
import { Check, Minus } from 'lucide-react'
import React from 'react'

/** Tak/nie jako ikona zamiast „prawda/fałszywe”. */
export default function BoolCell({ cellData }: DefaultCellComponentProps) {
  return cellData ? (
    <span className="mi-bool mi-bool--yes"><Check size={16} aria-hidden /> Tak</span>
  ) : (
    <span className="mi-bool"><Minus size={16} aria-hidden /><span className="sr-only">Nie</span></span>
  )
}
