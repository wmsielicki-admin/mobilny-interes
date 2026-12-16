import type { Field } from 'payload'
import { describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { HINT_KEYS, LIST_HINTS } from '@/lib/adminHints'

/** Ścieżki pól jak w adminHints: nazwy grup i tablic z kropką, row/collapsible/tabs bez nazwy pomijane. */
function paths(fields: Field[], prefix = ''): Map<string, Field> {
  const out = new Map<string, Field>()
  for (const f of fields as (Field & { name?: string; fields?: Field[]; tabs?: { name?: string; fields: Field[] }[] })[]) {
    if (f.name) out.set(`${prefix}${f.name}`, f)
    if (Array.isArray(f.tabs)) for (const tab of f.tabs) for (const [k, v] of paths(tab.fields, tab.name ? `${prefix}${tab.name}.` : prefix)) out.set(k, v)
    if (Array.isArray(f.fields)) for (const [k, v] of paths(f.fields, f.name ? `${prefix}${f.name}.` : prefix)) out.set(k, v)
  }
  return out
}

describe('admin hints (examples in empty fields)', async () => {
  const cfg = await config

  it('every hint points to an existing field and ends up in the admin config', () => {
    for (const [slug, hints] of Object.entries(HINT_KEYS.collections)) {
      const coll = cfg.collections.find((c) => c.slug === slug)
      expect(coll, slug).toBeTruthy()
      const all = paths(coll!.fields)
      const missing = Object.keys(hints).filter((k) => !all.has(k))
      expect(missing, slug).toEqual([])
      for (const [key, hint] of Object.entries(hints)) {
        const field = all.get(key) as (Field & { admin?: { placeholder?: unknown; description?: unknown } }) | undefined
        expect(field, `${slug}.${key}`).toBeTruthy()
        expect(field!.admin?.placeholder ?? field!.admin?.description, `${slug}.${key}`).toBeTruthy()
        if (hint.desc && !hint.ph) expect(field!.admin?.description).toBeTruthy()
      }
    }
    for (const [slug, hints] of Object.entries(HINT_KEYS.globals)) {
      const g = cfg.globals.find((x) => x.slug === slug)
      expect(g, slug).toBeTruthy()
      const all = paths(g!.fields)
      expect(Object.keys(hints).filter((k) => !all.has(k)), slug).toEqual([])
    }
  })

  it('every list with an empty-state hint exists and has a Polish description', () => {
    for (const [slug, hint] of Object.entries(LIST_HINTS)) {
      const coll = cfg.collections.find((c) => c.slug === slug)
      expect(coll, slug).toBeTruthy()
      expect(hint.empty.pl.length).toBeGreaterThan(20)
      expect(coll!.admin?.description, slug).toBeTruthy()
    }
  })

  it('keeps existing descriptions (does not overwrite them)', () => {
    const listings = cfg.collections.find((c) => c.slug === 'listings')!
    const city = paths(listings.fields).get('city') as Field & { admin?: { description?: { pl?: string } } }
    expect(city.admin?.description?.pl).toMatch(/Lizbona/)
  })
})
