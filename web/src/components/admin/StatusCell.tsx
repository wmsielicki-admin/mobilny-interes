'use client'
import type { DefaultCellComponentProps } from 'payload'
import React from 'react'

/** Kolor plakietki statusu: zielony = gotowe, bursztyn = wymaga uwagi, czerwony = problem, szary = nieaktywne. */
const TONE: Record<string, 'ok' | 'warn' | 'bad' | 'mute' | 'info'> = {
  published: 'ok', active: 'ok', paid: 'ok', issued: 'info', scheduled: 'info', forwarded: 'info', under_offer: 'info',
  pending: 'warn', new: 'warn', in_progress: 'warn', review: 'warn', planned: 'info', idea: 'mute',
  overdue: 'bad', rejected: 'bad', spam: 'bad', cancelled: 'bad', blocked: 'bad',
  open: 'ok', delivered: 'ok',
  reviewed: 'ok', qualified: 'ok', dismissed: 'mute', draft: 'mute', archived: 'mute', closed: 'mute', finished: 'mute', paused: 'mute', sold: 'mute',
}

type Opt = { value: string; label: string | Record<string, string> } | string

export default function StatusCell({ cellData, field }: DefaultCellComponentProps) {
  if (cellData === null || cellData === undefined || cellData === '') return <span className="mi-cell-empty">–</span>
  const value = String(cellData)
  const options = ((field as { options?: Opt[] })?.options ?? []) as Opt[]
  const opt = options.find((o) => (typeof o === 'string' ? o : o.value) === value)
  let label = value
  if (opt && typeof opt !== 'string') label = typeof opt.label === 'string' ? opt.label : opt.label.pl ?? opt.label.en ?? value
  return <span className={`mi-pill mi-pill--${TONE[value] ?? 'mute'}`}>{label}</span>
}
