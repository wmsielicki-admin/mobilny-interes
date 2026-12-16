'use client'
import type { DefaultCellComponentProps } from 'payload'
import React from 'react'

/** Kwota z walutą rekordu (pole currency), sformatowana po polsku. */
export default function MoneyCell({ cellData, rowData }: DefaultCellComponentProps) {
  if (typeof cellData !== 'number') {
    return <span className="mi-cell-empty">{rowData?.priceOnRequest ? 'na zapytanie' : '–'}</span>
  }
  const currency = typeof rowData?.currency === 'string' ? rowData.currency : 'PLN'
  let text: string
  try {
    text = new Intl.NumberFormat('pl-PL', { style: 'currency', currency, maximumFractionDigits: 0 }).format(cellData)
  } catch {
    text = `${new Intl.NumberFormat('pl-PL').format(cellData)} ${currency}`
  }
  return <span className="mi-cell-money">{text}</span>
}
