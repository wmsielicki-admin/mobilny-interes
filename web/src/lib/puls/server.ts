import type { Payload, Where } from 'payload'

import { getPayloadClient } from '@/lib/payload'
import { checkPassword, currentPulsUser, loadAccount, type PulsUser } from './auth'
import { cleanOverrides } from './texts'
import { DEFAULT_CASH, normalizeSettings, uid, type CashRow, type ImportInfo, type Line, type Settings } from './types'

export type { PulsUser } from './auth'
export type PulsFirm = { id: number; name: string; settings: Settings; memberIds: number[]; managerIds: number[] }
export type PulsMonthData = { id: number | null; month: string; lines: Line[]; imports: ImportInfo[] }

/** Superadministrator Pulsu zarządza wszystkimi firmami (zakłada je, dodaje osoby, zmienia teksty). */
export const isPulsAdmin = (user: PulsUser | null | undefined) => Boolean(user?.superadmin) && !user?.codePending

const ids = (v: unknown): number[] =>
  (Array.isArray(v) ? v : []).map((m) => (typeof m === 'object' && m ? (m as { id: number }).id : Number(m))).filter((n) => Number.isInteger(n))

const toFirm = (doc: { id: number; name: string; settings?: unknown; members?: unknown; managers?: unknown }): PulsFirm => {
  const memberIds = ids(doc.members)
  return {
    id: doc.id,
    name: doc.name,
    settings: normalizeSettings(doc.settings),
    memberIds,
    // Zarządzać może tylko osoba, która nadal ma dostęp do firmy
    managerIds: ids(doc.managers).filter((m) => memberIds.includes(m)),
  }
}

/** Właściciel firmy: dodaje i usuwa osoby, nadaje rolę właściciela. Superadministrator zawsze. */
export const canManage = (user: PulsUser | null | undefined, firm: PulsFirm) =>
  Boolean(user) && (isPulsAdmin(user) || firm.managerIds.includes(user!.id))

export const pulsCodeUrl = (back: string) => `/puls/kod?next=${encodeURIComponent(back)}`

/** Dokąd odesłać przed pokazaniem strony Pulsu (null = można pokazać). */
export function pulsGate(user: PulsUser | null | undefined, back: string): string | null {
  if (!user) return '/puls/logowanie'
  if (user.codePending) return pulsCodeUrl(back)
  return null
}

/** Zalogowana osoba Pulsu (własna sesja Pulsu, bez kont Mobilnego Interesu). */
export async function pulsContext() {
  const payload = await getPayloadClient()
  const user = await currentPulsUser(payload)
  return { user, payload, admin: isPulsAdmin(user) }
}

/** Firmy, do których osoba ma dostęp (superadministrator: wszystkie). */
export async function listFirms(payload: Payload, user: PulsUser | null): Promise<PulsFirm[]> {
  if (!user || user.codePending) return []
  const where: Where = isPulsAdmin(user) ? {} : { members: { contains: user.id } }
  const res = await payload.find({ collection: 'puls-firms', where, overrideAccess: true, depth: 0, limit: 200, sort: 'name' })
  return res.docs.map((d) => toFirm(d as never))
}

/** Firma, jeśli osoba jest jej członkiem albo superadministratorem; inaczej null (strona 404). */
export async function getFirm(payload: Payload, user: PulsUser | null, id: unknown): Promise<PulsFirm | null> {
  const firmId = Number(id)
  if (!user || user.codePending || !Number.isInteger(firmId) || firmId <= 0) return null
  const doc = await payload.findByID({ collection: 'puls-firms', id: firmId, overrideAccess: true, depth: 0, disableErrors: true })
  if (!doc) return null
  const firm = toFirm(doc as never)
  if (!isPulsAdmin(user) && !firm.memberIds.includes(user.id)) return null
  return firm
}

const asLines = (v: unknown): Line[] => (Array.isArray(v) ? (v as Line[]).filter((l) => l && typeof l.component === 'string') : [])
const asImports = (v: unknown): ImportInfo[] => (Array.isArray(v) ? (v as ImportInfo[]) : [])

export async function getMonths(payload: Payload, firmId: number, months: string[]): Promise<Map<string, PulsMonthData>> {
  const res = await payload.find({
    collection: 'puls-months',
    where: { and: [{ firm: { equals: firmId } }, { month: { in: months } }] },
    overrideAccess: true,
    depth: 0,
    limit: months.length + 1,
    pagination: false,
  })
  const out = new Map<string, PulsMonthData>()
  for (const d of res.docs) out.set(d.month, { id: d.id, month: d.month, lines: asLines(d.lines), imports: asImports(d.imports) })
  return out
}

export async function getMonth(payload: Payload, firmId: number, month: string): Promise<PulsMonthData> {
  return (await getMonths(payload, firmId, [month])).get(month) ?? { id: null, month, lines: [], imports: [] }
}

/** Zapis miesiąca: tworzy dokument przy pierwszym zapisie. */
export async function saveMonth(payload: Payload, firmId: number, data: PulsMonthData) {
  const body = { lines: data.lines, imports: data.imports }
  if (data.id) await payload.update({ collection: 'puls-months', id: data.id, data: body, overrideAccess: true })
  else await payload.create({ collection: 'puls-months', data: { firm: firmId, month: data.month, ...body }, overrideAccess: true })
}

/** Lata z danymi (do wyboru okresu). */
export async function monthsWithData(payload: Payload, firmId: number): Promise<string[]> {
  const res = await payload.find({ collection: 'puls-months', where: { firm: { equals: firmId } }, overrideAccess: true, depth: 0, limit: 500, pagination: false, select: { month: true, lines: true } })
  return res.docs.filter((d) => asLines(d.lines).length > 0).map((d) => d.month).sort()
}

/**
 * Czy wklejona wartość to hasło do konta tej osoby w Pulsie (przeglądarka potrafi wpisać zapisane hasło
 * w pole tokenu). Hasła nigdy nie zapisujemy jako tokenu.
 */
export async function isOwnPassword(payload: Payload, accountId: number, value: string): Promise<boolean> {
  if (!value) return false
  const doc = await loadAccount(payload, accountId)
  return Boolean(doc) && (await checkPassword(doc!, value))
}

const CASH_TYPES = ['account', 'in', 'out'] as const
export const asCash = (v: unknown): CashRow[] =>
  (Array.isArray(v) ? v : [])
    .filter((r) => r && typeof r.name === 'string' && (CASH_TYPES as readonly string[]).includes(r.type))
    .map((r) => ({ id: String(r.id || uid()), type: r.type, name: r.name, amount: typeof r.amount === 'number' && Number.isFinite(r.amount) ? r.amount : null }))

/**
 * Gotówka miesiąca. Pusty miesiąc startuje z nazwami pozycji z ostatniego miesiąca, w którym je wpisano
 * (bez kwot), a jeśli takiego nie ma: z ustawień firmy albo z pozycji domyślnych.
 */
export async function getCash(payload: Payload, firmId: number, month: string, settings: Settings): Promise<{ rows: CashRow[]; fromMonth: string | null }> {
  const res = await payload.find({
    collection: 'puls-months',
    where: { and: [{ firm: { equals: firmId } }, { month: { less_than_equal: month } }] },
    overrideAccess: true,
    depth: 0,
    limit: 24,
    sort: '-month',
    select: { month: true, cash: true },
  })
  const own = res.docs.find((d) => d.month === month)
  const rows = asCash((own as { cash?: unknown } | undefined)?.cash)
  if (rows.length) return { rows, fromMonth: month }
  const prev = res.docs.find((d) => d.month < month && asCash((d as { cash?: unknown }).cash).length)
  if (prev) return { rows: asCash((prev as { cash?: unknown }).cash).map((r) => ({ ...r, id: uid(), amount: null })), fromMonth: null }
  return { rows: (settings.cash?.length ? settings.cash : DEFAULT_CASH).map((c) => ({ id: uid(), type: c.type, name: c.name, amount: null })), fromMonth: null }
}

export async function saveCash(payload: Payload, firmId: number, month: string, rows: CashRow[]) {
  const found = await payload.find({ collection: 'puls-months', where: { and: [{ firm: { equals: firmId } }, { month: { equals: month } }] }, overrideAccess: true, depth: 0, limit: 1 })
  const id = found.docs[0]?.id
  if (id) await payload.update({ collection: 'puls-months', id, data: { cash: rows }, overrideAccess: true })
  else await payload.create({ collection: 'puls-months', data: { firm: firmId, month, lines: [], imports: [], cash: rows }, overrideAccess: true })
}

/** Teksty ekranów zmienione przez administratora (globalne dla Pulsu). Błąd bazy = teksty oryginalne. */
export async function getPulsTexts(payload: Payload): Promise<Record<string, string>> {
  try {
    const doc = (await payload.findGlobal({ slug: 'puls-texts', overrideAccess: true, depth: 0 })) as { overrides?: unknown }
    return cleanOverrides(doc?.overrides)
  } catch {
    return {}
  }
}
