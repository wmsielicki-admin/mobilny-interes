import type { Config, Field } from 'payload'

/**
 * Daty w panelu w polskim zapisie (16.12.2026 zamiast 12/16/2026).
 * Payload domyślnie pokazuje w polach daty format amerykański, niezależnie od języka panelu,
 * dlatego wtyczka uzupełnia displayFormat w każdym polu daty, które go nie ma.
 */
const FORMATS: Record<string, string> = {
  dayOnly: 'dd.MM.yyyy',
  dayAndTime: 'dd.MM.yyyy, HH:mm',
  timeOnly: 'HH:mm',
  monthOnly: 'MM.yyyy',
}

export const polishDateFormat = (appearance?: string): string => FORMATS[appearance ?? 'dayOnly'] ?? FORMATS.dayOnly

export const withPolishDates = (fields: Field[]): Field[] =>
  fields.map((field) => {
    const f = field as Field & Record<string, any>
    if (f.type === 'date') {
      const date = f.admin?.date ?? {}
      if (date.displayFormat) return field
      return { ...f, admin: { ...f.admin, date: { ...date, displayFormat: polishDateFormat(date.pickerAppearance) } } } as Field
    }
    if (f.type === 'tabs') return { ...f, tabs: f.tabs.map((t: any) => ({ ...t, fields: withPolishDates(t.fields) })) } as Field
    if (Array.isArray(f.fields)) return { ...f, fields: withPolishDates(f.fields) } as Field
    if (Array.isArray(f.blocks)) return { ...f, blocks: f.blocks.map((b: any) => ({ ...b, fields: withPolishDates(b.fields) })) } as Field
    return field
  })

export const polishDatesPlugin = (config: Config): Config => ({
  ...config,
  collections: config.collections?.map((c) => ({ ...c, fields: withPolishDates(c.fields) })),
  globals: config.globals?.map((g) => ({ ...g, fields: withPolishDates(g.fields) })),
})
