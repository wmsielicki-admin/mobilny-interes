import type { Payload, TypedUser, Where } from 'payload'

import { STAFF_ROLES, hasRole, rolesOf, twoFactorPending, twoFactorSetupRequired } from '@/access/roles'
import { getCurrentUser, getPayloadClient } from '@/lib/payload'
import { cleanOverrides } from './texts'
import { DEFAULT_CASH, normalizeSettings, uid, type CashRow, type ImportInfo, type Line, type Settings } from './types'

export type PulsFirm = { id: number; name: string; settings: Settings; memberIds: number[]; managerIds: number[] }
export type PulsMonthData = { id: number | null; month: string; lines: Line[]; imports: ImportInfo[] }

/** Administrator platformy zarządza wszystkimi firmami (zakłada je, dodaje osoby). */
export const isPulsAdmin = (user: TypedUser | null | undefined) => hasRole(user as never, 'admin')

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

/** Właściciel firmy: dodaje i usuwa osoby, nadaje rolę właściciela. Administrator zawsze. */
export const canManage = (user: TypedUser | null | undefined, firm: PulsFirm) =>
  Boolean(user) && (isPulsAdmin(user) || firm.managerIds.includes(user!.id as number))

/**
 * Konto zespołu z kodem z aplikacji (2FA), które zalogowało się samym hasłem (np. na /puls/logowanie):
 * do potwierdzenia kodu nie ma uprawnień administratora. Wtedy odsyłamy je po kod i z powrotem do Pulsu.
 */
export function needsTwoFactor(user: TypedUser | null | undefined): boolean {
  if (!user || !rolesOf(user as never).some((r) => STAFF_ROLES.includes(r))) return false
  return twoFactorPending(user as never) || twoFactorSetupRequired(user as never)
}

export const twoFactorUrl = (back: string) => `/admin/unauthorized?redirect=${encodeURIComponent(back)}`

/** Konto spoza zespołu z włączonym kodem logowania, które nie potwierdziło jeszcze tej sesji kodem. */
export const needsPulsCode = (user: TypedUser | null | undefined) => Boolean(user) && !needsTwoFactor(user) && twoFactorPending(user as never)

export const pulsCodeUrl = (back: string) => `/puls/kod?next=${encodeURIComponent(back)}`

/** Dokąd odesłać przed pokazaniem strony Pulsu (null = można pokazać). */
export function pulsGate(user: TypedUser | null | undefined, back: string): string | null {
  if (!user) return '/puls/logowanie'
  if (needsTwoFactor(user)) return twoFactorUrl(back)
  if (needsPulsCode(user)) return pulsCodeUrl(back)
  return null
}

export async function pulsContext() {
  const user = (await getCurrentUser()) as TypedUser | null
  const payload = await getPayloadClient()
  return { user, payload, admin: isPulsAdmin(user) }
}

/** Firmy, do których użytkownik ma dostęp (administrator: wszystkie). */
export async function listFirms(payload: Payload, user: TypedUser | null): Promise<PulsFirm[]> {
  if (!user || twoFactorPending(user as never)) return []
  const where: Where = isPulsAdmin(user) ? {} : { members: { contains: user.id } }
  const res = await payload.find({ collection: 'puls-firms', where, overrideAccess: true, depth: 0, limit: 200, sort: 'name' })
  return res.docs.map((d) => toFirm(d as never))
}

/** Firma, jeśli użytkownik jest jej członkiem albo administratorem; inaczej null (strona 404). */
export async function getFirm(payload: Payload, user: TypedUser | null, id: unknown): Promise<PulsFirm | null> {
  const firmId = Number(id)
  if (!user || twoFactorPending(user as never) || !Number.isInteger(firmId) || firmId <= 0) return null
  const doc = await payload.findByID({ collection: 'puls-firms', id: firmId, overrideAccess: true, depth: 0, disableErrors: true })
  if (!doc) return null
  const firm = toFirm(doc as never)
  if (!isPulsAdmin(user) && !firm.memberIds.includes(user.id as number)) return null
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

const HASH_PREFIXES: Record<string, number> = { 'pbkdf2-sha256-100k-v1:': 100000, 'pbkdf2-sha256-v1:': 600000 }

/**
 * Czy wklejona wartość to hasło do konta tej osoby (przeglądarka potrafi wpisać zapisane hasło
 * w pole tokenu). Sprawdzamy tak samo jak Payload przy logowaniu; hasła nigdy nie zapisujemy jako tokenu.
 */
export async function isOwnPassword(payload: Payload, userId: number, value: string): Promise<boolean> {
  if (!value) return false
  const doc = (await payload.findByID({ collection: 'users', id: userId, depth: 0, overrideAccess: true, showHiddenFields: true, disableErrors: true })) as {
    hash?: string | null
    salt?: string | null
  } | null
  if (!doc?.hash || !doc.salt) return false
  let stored = doc.hash
  let iterations = 25000
  let keyLength = 512
  for (const [prefix, it] of Object.entries(HASH_PREFIXES)) {
    if (stored.startsWith(prefix)) {
      stored = stored.slice(prefix.length)
      iterations = it
      keyLength = 32
    }
  }
  const { pbkdf2, timingSafeEqual } = await import('node:crypto')
  const computed = await new Promise<Buffer | null>((resolve) => pbkdf2(value, doc.salt!, iterations, keyLength, 'sha256', (err, key) => resolve(err ? null : key)))
  const expected = Buffer.from(stored, 'hex')
  return Boolean(computed && computed.length === expected.length && timingSafeEqual(computed, expected))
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
