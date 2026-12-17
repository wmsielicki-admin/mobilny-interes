import type { Payload, TypedUser, Where } from 'payload'

import { STAFF_ROLES, hasRole, rolesOf, twoFactorPending, twoFactorSetupRequired } from '@/access/roles'
import { getCurrentUser, getPayloadClient } from '@/lib/payload'
import { normalizeSettings, type ImportInfo, type Line, type Settings } from './types'

export type PulsFirm = { id: number; name: string; settings: Settings; memberIds: number[] }
export type PulsMonthData = { id: number | null; month: string; lines: Line[]; imports: ImportInfo[] }

/** Administrator platformy zarządza wszystkimi firmami (zakłada je, dodaje osoby). */
export const isPulsAdmin = (user: TypedUser | null | undefined) => hasRole(user as never, 'admin')

const toFirm = (doc: { id: number; name: string; settings?: unknown; members?: unknown }): PulsFirm => ({
  id: doc.id,
  name: doc.name,
  settings: normalizeSettings(doc.settings),
  memberIds: (Array.isArray(doc.members) ? doc.members : []).map((m) => (typeof m === 'object' && m ? (m as { id: number }).id : Number(m))),
})

/**
 * Konto zespołu z kodem z aplikacji (2FA), które zalogowało się samym hasłem (np. na /puls/logowanie):
 * do potwierdzenia kodu nie ma uprawnień administratora. Wtedy odsyłamy je po kod i z powrotem do Pulsu.
 */
export function needsTwoFactor(user: TypedUser | null | undefined): boolean {
  if (!user || !rolesOf(user as never).some((r) => STAFF_ROLES.includes(r))) return false
  return twoFactorPending(user as never) || twoFactorSetupRequired(user as never)
}

export const twoFactorUrl = (back: string) => `/admin/unauthorized?redirect=${encodeURIComponent(back)}`

export async function pulsContext() {
  const user = (await getCurrentUser()) as TypedUser | null
  const payload = await getPayloadClient()
  return { user, payload, admin: isPulsAdmin(user) }
}

/** Firmy, do których użytkownik ma dostęp (administrator: wszystkie). */
export async function listFirms(payload: Payload, user: TypedUser | null): Promise<PulsFirm[]> {
  if (!user) return []
  const where: Where = isPulsAdmin(user) ? {} : { members: { contains: user.id } }
  const res = await payload.find({ collection: 'puls-firms', where, overrideAccess: true, depth: 0, limit: 200, sort: 'name' })
  return res.docs.map((d) => toFirm(d as never))
}

/** Firma, jeśli użytkownik jest jej członkiem albo administratorem; inaczej null (strona 404). */
export async function getFirm(payload: Payload, user: TypedUser | null, id: unknown): Promise<PulsFirm | null> {
  const firmId = Number(id)
  if (!user || !Number.isInteger(firmId) || firmId <= 0) return null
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
