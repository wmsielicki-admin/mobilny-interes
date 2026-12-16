'use client'
import type { DefaultCellComponentProps } from 'payload'
import React from 'react'

/** Kompletność ogłoszenia jako pasek z procentem. */
export default function PercentCell({ cellData }: DefaultCellComponentProps) {
  if (typeof cellData !== 'number') return <span className="mi-cell-empty">–</span>
  const tone = cellData >= 80 ? 'ok' : cellData >= 60 ? 'warn' : 'bad'
  return (
    <span className={`mi-meter mi-meter--${tone}`} title={`${cellData}%`}>
      <span className="mi-meter__bar"><span style={{ width: `${cellData}%` }} /></span>
      <span className="mi-meter__val">{cellData}%</span>
    </span>
  )
}
