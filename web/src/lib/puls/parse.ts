/**
 * Odczyt miesięcznych raportów (Excel .xlsx i CSV) bez zewnętrznych bibliotek.
 * Działa w przeglądarce i w Node (DecompressionStream), więc plik nie musi trafiać na serwer:
 * na serwer idą tylko odczytane wiersze (tekst + kwota).
 */
import type { ImportSource, Mapping, Rule } from './types'

export type Table = string[][]

/** Kwota z tekstu: „1 234,56”, „-1.234,56 zł”, „1,234.56”, „(120,00)”. null, gdy to nie liczba. */
export function parseAmount(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  if (typeof raw !== 'string') return null
  let s = raw.trim()
  if (!s) return null
  let neg = false
  if (/^\(.*\)$/.test(s)) {
    neg = true
    s = s.slice(1, -1)
  }
  s = s.replace(/(zł|pln|eur|€|\$)/gi, '').replace(/[\s\u00a0\u202f']/g, '')
  if (s.endsWith('-')) {
    neg = true
    s = s.slice(0, -1)
  }
  if (!/^[-+]?[\d.,]+$/.test(s)) return null
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma > -1 && lastDot > -1) {
    // Separator dziesiętny = ten, który występuje później
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (lastComma > -1) {
    // Polski zapis: jeden przecinek = część dziesiętna; kilka = separatory tysięcy („1,234,567”)
    s = s.split(',').length > 2 ? s.replace(/,/g, '') : s.replace(',', '.')
  } else if (lastDot > -1 && s.split('.').length > 2) {
    s = s.replace(/\./g, '')
  }
  const n = Number(s)
  if (!Number.isFinite(n)) return null
  return neg ? -Math.abs(n) : n
}

/** CSV z separatorem ; , lub tabulatorem (wykrywanym po pierwszych wierszach), z cudzysłowami. */
export function parseCsv(text: string): Table {
  const src = text.replace(/^\uFEFF/, '')
  const sample = src.split(/\r?\n/).slice(0, 10).join('\n')
  const count = (ch: string) => sample.split(ch).length - 1
  const delim = [';', '\t', ','].sort((a, b) => count(b) - count(a))[0]
  const rows: Table = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += ch
    } else if (ch === '"' && cell === '') quoted = true
    else if (ch === delim) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ''))
}

// ---------- XLSX (zip + XML) ----------

type ZipEntry = { name: string; method: number; compSize: number; offset: number }

function zipEntries(buf: Uint8Array): ZipEntry[] {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('To nie jest plik .xlsx (brak struktury ZIP).')
  const count = dv.getUint16(eocd + 10, true)
  let p = dv.getUint32(eocd + 16, true)
  const out: ZipEntry[] = []
  const dec = new TextDecoder()
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break
    const method = dv.getUint16(p + 10, true)
    const compSize = dv.getUint32(p + 20, true)
    const nameLen = dv.getUint16(p + 28, true)
    const extraLen = dv.getUint16(p + 30, true)
    const commentLen = dv.getUint16(p + 32, true)
    const offset = dv.getUint32(p + 42, true)
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nameLen))
    out.push({ name, method, compSize, offset })
    p += 46 + nameLen + extraLen + commentLen
  }
  return out
}

async function zipRead(buf: Uint8Array, e: ZipEntry): Promise<string> {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  const nameLen = dv.getUint16(e.offset + 26, true)
  const extraLen = dv.getUint16(e.offset + 28, true)
  const start = e.offset + 30 + nameLen + extraLen
  const data = buf.slice(start, start + e.compSize)
  if (e.method === 0) return new TextDecoder().decode(data)
  if (e.method !== 8) throw new Error('Nieobsługiwana kompresja w pliku .xlsx.')
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new TextDecoder().decode(await new Response(stream).arrayBuffer())
}

const xmlText = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&')

const colIndex = (ref: string) => {
  const letters = ref.replace(/\d+/g, '')
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

export type Workbook = { sheets: { name: string; rows: Table }[] }

export async function parseXlsx(input: ArrayBuffer | Uint8Array): Promise<Workbook> {
  const buf = input instanceof Uint8Array ? input : new Uint8Array(input)
  const entries = zipEntries(buf)
  const find = (n: string) => entries.find((e) => e.name.replace(/^\//, '').toLowerCase() === n.toLowerCase())
  const wbEntry = find('xl/workbook.xml')
  if (!wbEntry) throw new Error('To nie jest skoroszyt Excela (.xlsx).')
  const wb = await zipRead(buf, wbEntry)
  const relsEntry = find('xl/_rels/workbook.xml.rels')
  const rels = relsEntry ? await zipRead(buf, relsEntry) : ''
  const relTarget = new Map<string, string>()
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /Id="([^"]+)"/.exec(m[0])?.[1]
    const target = /Target="([^"]+)"/.exec(m[0])?.[1]
    if (id && target) relTarget.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target}`)
  }
  const ssEntry = find('xl/sharedStrings.xml')
  const strings: string[] = []
  if (ssEntry) {
    const ss = await zipRead(buf, ssEntry)
    for (const m of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      // Tylko tekst z <t>, bez fonetycznych podpowiedzi <rPh>
      const body = m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')
      strings.push([...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => xmlText(t[1])).join(''))
    }
  }
  const sheets: Workbook['sheets'] = []
  for (const m of wb.matchAll(/<sheet\b[^>]*\/?>/g)) {
    const name = xmlText(/name="([^"]*)"/.exec(m[0])?.[1] ?? `Arkusz ${sheets.length + 1}`)
    const rid = /r:id="([^"]+)"/.exec(m[0])?.[1] ?? ''
    const path = relTarget.get(rid) ?? `xl/worksheets/sheet${sheets.length + 1}.xml`
    const entry = find(path)
    if (!entry) continue
    const xml = await zipRead(buf, entry)
    const rows: Table = []
    for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>|<row\b[^>]*\/>/g)) {
      const row: string[] = []
      let next = 0
      for (const c of (r[1] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1]
        const body = c[2] ?? ''
        const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1]
        const idx = ref ? colIndex(ref) : next
        next = idx + 1
        const t = /\bt="([^"]+)"/.exec(attrs)?.[1]
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1]
        let val = ''
        if (t === 's') val = strings[Number(v)] ?? ''
        else if (t === 'inlineStr') val = [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((x) => xmlText(x[1])).join('')
        else if (v != null) val = xmlText(v)
        while (row.length < idx) row.push('')
        row[idx] = val.trim()
      }
      rows.push(row)
    }
    sheets.push({ name, rows: rows.filter((r) => r.some((c) => c !== '')) })
  }
  if (!sheets.length) throw new Error('W pliku nie ma żadnego arkusza z danymi.')
  return { sheets }
}

/** Odczyt pliku po nazwie: .xlsx albo .csv/.txt. Stary format .xls nie jest obsługiwany. */
export async function readTable(fileName: string, data: ArrayBuffer): Promise<Workbook> {
  const lower = fileName.toLowerCase()
  if (lower.endsWith('.xls')) throw new Error('Stary format .xls: otwórz plik w Excelu i zapisz jako .xlsx albo .csv.')
  if (lower.endsWith('.pdf')) throw new Error('PDF nie zawiera tabeli do odczytu. Pobierz ten sam raport jako Excel (.xlsx) albo CSV.')
  const bytes = new Uint8Array(data)
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return parseXlsx(bytes)
  let text = new TextDecoder('utf-8').decode(bytes)
  // Polskie eksporty bywają w Windows-1250: wtedy UTF-8 daje znaki zastępcze
  if (text.includes('\uFFFD')) {
    try {
      text = new TextDecoder('windows-1250').decode(bytes)
    } catch {
      // zostawiamy UTF-8
    }
  }
  return { sheets: [{ name: fileName, rows: parseCsv(text) }] }
}

/** Wiersz nagłówka: pierwszy z co najmniej dwiema komórkami tekstowymi, po którym są liczby. */
export function detectHeaderRow(rows: Table): number {
  const limit = Math.min(rows.length, 30)
  for (let i = 0; i < limit; i++) {
    const texts = rows[i].filter((c) => c && parseAmount(c) == null).length
    if (texts < 2) continue
    const below = rows.slice(i + 1, i + 4)
    if (below.some((r) => r.some((c) => parseAmount(c) != null))) return i
  }
  return 0
}

export const headerNames = (row: string[]) => row.map((h, i) => (h?.trim() ? h.trim() : `Kolumna ${i + 1}`))

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/\s+/g, ' ')
    .trim()

/** Podpowiedź kolumn: kwota netto / do wypłaty / koszt pracodawcy, tekst = kontrahent, opis, nazwisko. */
export function guessMapping(headers: string[], source: ImportSource): Mapping {
  const h = headers.map(norm)
  const pick = (patterns: RegExp[]) => {
    for (const p of patterns) {
      const i = h.findIndex((x) => p.test(x))
      if (i > -1) return headers[i]
    }
    return ''
  }
  const amountPatterns: Record<ImportSource, RegExp[]> = {
    revenue: [/netto/, /wartosc/, /kwota/, /przychod/, /suma/, /razem/],
    invoices: [/netto/, /kwota/, /wartosc/, /brutto/],
    payroll: [/koszt pracodawcy/, /calkowity koszt/, /koszt/, /brutto/, /do wyplaty/],
  }
  const textPatterns: Record<ImportSource, RegExp[]> = {
    revenue: [/skladnik/, /nazwa/, /usluga/, /opis/, /kategori/, /klient|kontrahent/],
    invoices: [/kontrahent|dostawc|sprzedawc/, /opis|tresc|nazwa/, /kategori/],
    payroll: [/nazwisk|pracownik|imie/, /dzial|stanowisk|wydzial/],
  }
  const amountCol = pick(amountPatterns[source])
  const textCols: string[] = []
  // „NIP kontrahenta”, „Numer dokumentu”, daty itp. nie nadają się do rozpoznania pozycji
  const notText = /\bnip\b|numer|^nr\b|data|regon|vat|waluta/
  for (const p of textPatterns[source]) {
    const i = h.findIndex((x, idx) => p.test(x) && !notText.test(x) && !textCols.includes(headers[idx]) && headers[idx] !== amountCol)
    if (i > -1) textCols.push(headers[i])
  }
  if (!textCols.length) {
    const i = h.findIndex((x, idx) => headers[idx] !== amountCol)
    if (i > -1) textCols.push(headers[i])
  }
  return { textCols, amountCol }
}

/** key = wartość pierwszej kolumny tekstowej (np. kontrahent): z niej powstaje zapamiętana reguła. */
export type ImportRow = { text: string; key: string; amount: number }

/** Wiersze z kwotą wg mapowania. Pomija puste kwoty i wiersze podsumowań („Razem”, „Suma”). */
export function extractRows(rows: Table, headerRow: number, mapping: Mapping): ImportRow[] {
  const headers = headerNames(rows[headerRow] ?? [])
  const amountIdx = headers.indexOf(mapping.amountCol)
  const textIdx = mapping.textCols.map((c) => headers.indexOf(c)).filter((i) => i > -1)
  if (amountIdx < 0) return []
  const out: ImportRow[] = []
  for (const r of rows.slice(headerRow + 1)) {
    const amount = parseAmount(r[amountIdx] ?? '')
    if (amount == null || amount === 0) continue
    const text = textIdx.map((i) => r[i] ?? '').filter(Boolean).join(' · ')
    if (/^(razem|suma|ogolem|total|podsumowanie)\b/.test(norm(text))) continue
    if (!text && r.every((c, i) => i === amountIdx || !c)) continue
    const key = textIdx.length ? (r[textIdx[0]] ?? '').trim() : ''
    out.push({ text: text || '(bez opisu)', key: key || text, amount: Math.round(amount * 100) / 100 })
  }
  return out
}

const wholeWords = (t: string, m: string) => {
  const isWord = (ch: string | undefined) => !!ch && /[\p{L}\p{N}]/u.test(ch)
  for (let i = t.indexOf(m); i > -1; i = t.indexOf(m, i + 1)) if (!isWord(t[i - 1]) && !isWord(t[i + m.length])) return true
  return false
}

/** Reguła dla wiersza: najdłuższe pasujące dopasowanie (bez wielkości liter i polskich znaków). */
export function matchRule(text: string, rules: Rule[], source: ImportSource): Rule | null {
  const t = norm(text)
  let best: Rule | null = null
  for (const r of rules) {
    if (r.source !== 'any' && r.source !== source) continue
    const m = norm(r.match)
    if (!m || !t.includes(m)) continue
    // Pracownik: całe słowa („Nowak Jan” nie może złapać „Nowak Janina”)
    if (r.source === 'payroll' && !wholeWords(t, m)) continue
    if (!best || m.length > norm(best.match).length) best = r
  }
  return best
}

/** „12 000 + 13 500,50” → [12000, 13500.5] (np. faktura za I i II połowę miesiąca). Pojedyncza kwota też działa. */
export function splitAmounts(v: string): (number | null)[] {
  return String(v ?? '')
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => parseAmount(p))
}
