import { describe, expect, it } from 'vitest'
import type { Field } from 'payload'

import { polishDateFormat, withPolishDates } from '@/lib/polishDates'

describe('daty w panelu w polskim zapisie', () => {
  it('dobiera format do rodzaju pola', () => {
    expect(polishDateFormat()).toBe('dd.MM.yyyy')
    expect(polishDateFormat('dayAndTime')).toBe('dd.MM.yyyy, HH:mm')
    expect(polishDateFormat('monthOnly')).toBe('MM.yyyy')
  })

  it('uzupełnia pola daty także w zakładkach, grupach i tablicach, nie nadpisuje własnych formatów', () => {
    const fields = [
      { name: 'a', type: 'date' },
      { type: 'tabs', tabs: [{ label: 'T', fields: [{ name: 'b', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } }] }] },
      { name: 'g', type: 'group', fields: [{ name: 'c', type: 'date', admin: { date: { displayFormat: 'yyyy' } } }] },
      { name: 'arr', type: 'array', fields: [{ name: 'd', type: 'date' }] },
      { name: 'txt', type: 'text' },
    ] as unknown as Field[]
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const out = withPolishDates(fields) as any[]
    expect(out[0].admin.date.displayFormat).toBe('dd.MM.yyyy')
    expect(out[1].tabs[0].fields[0].admin.date).toEqual({ pickerAppearance: 'dayAndTime', displayFormat: 'dd.MM.yyyy, HH:mm' })
    expect(out[2].fields[0].admin.date.displayFormat).toBe('yyyy')
    expect(out[3].fields[0].admin.date.displayFormat).toBe('dd.MM.yyyy')
    expect(out[4]).toBe(fields[4])
  })
})
