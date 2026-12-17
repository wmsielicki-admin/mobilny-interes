'use server'

import crypto from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { emailLayout, emailText, sendSafe, siteUrl } from '@/lib/email'
import { clientMeta, isLockedError, recordFailedLogin } from '@/lib/loginLog'
import { getPayloadClient } from '@/lib/payload'
import { canManage, getFirm, getMonth, monthsWithData, isOwnPassword, pulsContext, saveCash, saveMonth } from '@/lib/puls/server'
import { reapplyRulesCore } from '@/lib/puls/reapply'
import { courierTemplate } from '@/lib/puls/templates'
import { cleanOverrides } from '@/lib/puls/texts'
import { encryptSecret, type KsefStored, type SaldeoStored } from '@/lib/puls/secret'
import { isValidNip } from '@/lib/completeness'
import {
  IMPORT_SOURCES,
  SHARED,
  isMonth,
  normalizeSettings,
  qtyId,
  uid,
  type ImportSource,
  type Line,
  type Mapping,
  type Rule,
  type CashRow,
  type Settings,
} from '@/lib/puls/types'

export type ActionResult = { ok?: boolean; error?: string; message?: string; link?: string }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_LINES = 5000
const clean = (s: unknown, max = 200) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max)
const money = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) && Math.abs(n) < 1e12 ? Math.round(n * 100) / 100 : null
}

async function setSession(token: string, exp?: number) {
  const c = await cookies()
  c.set('payload-token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: exp ? new Date(exp * 1000) : undefined,
  })
}

// ---------- logowanie ----------

export async function pulsLoginAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const payload = await getPayloadClient()
  const email = clean(fd.get('email'), 200)
  const meta = clientMeta(await headers())
  try {
    const res = await payload.login({ collection: 'users', data: { email, password: String(fd.get('password') ?? '') }, context: { loginSource: 'site', loginMeta: meta } })
    if (!res.token) return { error: 'Nieprawidłowy e-mail lub hasło.' }
    await setSession(res.token, res.exp)
  } catch (e) {
    await recordFailedLogin(payload, { email, locked: isLockedError(e), source: 'site', meta })
    return { error: isLockedError(e) ? 'Konto jest chwilowo zablokowane po kilku nieudanych próbach. Spróbuj za kilka minut.' : 'Nieprawidłowy e-mail lub hasło.' }
  }
  redirect('/puls')
}

export async function pulsLogoutAction() {
  const c = await cookies()
  c.delete('payload-token')
  redirect('/puls/logowanie')
}

export async function pulsSetPasswordAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const token = clean(fd.get('token'), 500)
  const password = String(fd.get('password') ?? '')
  if (password.length < 8) return { error: 'Hasło musi mieć co najmniej 8 znaków.' }
  if (password !== String(fd.get('password2') ?? '')) return { error: 'Hasła się różnią.' }
  const payload = await getPayloadClient()
  try {
    const res = await payload.resetPassword({ collection: 'users', data: { token, password }, overrideAccess: true })
    if (res.token) {
      const decoded = JSON.parse(Buffer.from(res.token.split('.')[1] ?? '', 'base64url').toString() || '{}') as { exp?: number }
      await setSession(res.token, decoded.exp)
    }
    const u = res.user as { id: number; emailVerified?: boolean | null }
    if (!u.emailVerified) {
      await payload
        .update({ collection: 'users', id: u.id, data: { emailVerified: true } as never, overrideAccess: true, context: { verifyingEmail: true, skipEmail: true } })
        .catch(() => undefined)
    }
  } catch {
    return { error: 'Link wygasł albo został już użyty. Poproś o nowy.' }
  }
  redirect('/puls')
}

// ---------- firmy i osoby ----------

export async function createFirmAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { user, payload, admin } = await pulsContext()
  if (!user || !admin) return { error: 'Firmy zakłada administrator.' }
  const name = clean(fd.get('name'), 120)
  if (name.length < 2) return { error: 'Podaj nazwę firmy.' }
  const doc = await payload.create({ collection: 'puls-firms', data: { name, members: [user.id as number], settings: normalizeSettings(null) }, overrideAccess: true })
  redirect(`/puls/${doc.id}/ustawienia`)
}

export async function addMemberAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { user, payload, admin } = await pulsContext()
  const firm = await getFirm(payload, user, fd.get('firmId'))
  if (!firm || !canManage(user, firm)) return { error: 'Osoby dodaje właściciel firmy.' }
  const asManager = fd.get('role') === 'owner'
  const email = clean(fd.get('email'), 200).toLowerCase()
  const name = clean(fd.get('name'), 120)
  if (!EMAIL.test(email)) return { error: 'Podaj poprawny adres e-mail.' }
  const found = await payload.find({ collection: 'users', where: { email: { equals: email } }, limit: 1, overrideAccess: true, depth: 0 })
  let memberId = found.docs[0]?.id as number | undefined
  let link: string | undefined
  if (!memberId) {
    // Nowe konto bez ról zespołu: dostęp tylko do tej firmy w Pulsie. Hasło ustawia sama osoba z linku.
    const created = await payload.create({
      collection: 'users',
      data: { email, name: name || undefined, roles: ['buyer'], password: crypto.randomBytes(32).toString('base64url') },
      overrideAccess: true,
      context: { trusted: true, skipEmail: true },
    })
    memberId = created.id as number
    const token = await payload.forgotPassword({ collection: 'users', data: { email }, disableEmail: true, overrideAccess: true })
    link = `${siteUrl().replace(/\/$/, '')}/puls/ustaw-haslo?token=${encodeURIComponent(String(token))}`
    const c = {
      title: `Dostęp do pulpitu Puls Firmy: ${firm.name}`,
      paragraphs: [
        `Masz dostęp do pulpitu kosztów i rentowności firmy ${firm.name}.`,
        'Kliknij przycisk i ustaw własne hasło. Link działa raz i wygasa po 24 godzinach. Potem logujesz się pod adresem /puls.',
      ],
      button: { label: 'Ustaw hasło', href: link },
    }
    await sendSafe(payload, { to: email, subject: c.title, html: emailLayout(c), text: emailText(c) })
    payload.logger.info(`PULS: ${user?.email} dodał nowe konto ${email} do firmy ${firm.id}`)
  }
  const members = firm.memberIds.includes(memberId) ? firm.memberIds : [...firm.memberIds, memberId]
  const managers = asManager && !firm.managerIds.includes(memberId) ? [...firm.managerIds, memberId] : firm.managerIds
  await payload.update({ collection: 'puls-firms', id: firm.id, data: { members, managers }, overrideAccess: true })
  if (!admin) payload.logger.info(`PULS: ${user?.email} dał dostęp ${email} do firmy ${firm.id}${asManager ? ' (właściciel)' : ''}`)
  revalidatePath(`/puls/${firm.id}/ustawienia`)
  return link
    ? { ok: true, message: `Dodano ${email}. Wysłaliśmy link do ustawienia hasła (jeśli wysyłka maili działa). Możesz też przekazać go sam:`, link }
    : { ok: true, message: `Dodano ${email}. Ta osoba loguje się swoim dotychczasowym hasłem pod adresem /puls.` }
}

export async function removeMemberAction(firmId: number, memberId: number): Promise<ActionResult> {
  const { user, payload, admin } = await pulsContext()
  const firm = await getFirm(payload, user, firmId)
  if (!firm || !canManage(user, firm)) return { error: 'Osoby usuwa właściciel firmy.' }
  if (memberId === user!.id) return { error: 'Nie możesz odebrać dostępu sobie.' }
  if (!admin && firm.managerIds.includes(memberId)) return { error: 'Najpierw odbierz tej osobie rolę właściciela.' }
  await payload.update({
    collection: 'puls-firms',
    id: firm.id,
    data: { members: firm.memberIds.filter((m) => m !== memberId), managers: firm.managerIds.filter((m) => m !== memberId) },
    overrideAccess: true,
  })
  payload.logger.info(`PULS: ${user?.email} odebrał dostęp osobie ${memberId} w firmie ${firm.id}`)
  revalidatePath(`/puls/${firm.id}/ustawienia`)
  return { ok: true }
}

/** Rola właściciela: dodaje i usuwa osoby. Siebie nie można jej odebrać (żeby firma nie została bez właściciela). */
export async function setManagerAction(firmId: number, memberId: number, on: boolean): Promise<ActionResult> {
  const { user, payload, admin } = await pulsContext()
  const firm = await getFirm(payload, user, firmId)
  if (!firm || !canManage(user, firm)) return { error: 'Role nadaje właściciel firmy.' }
  if (!firm.memberIds.includes(memberId)) return { error: 'Ta osoba nie ma dostępu do firmy.' }
  if (!on && memberId === user!.id && !admin) return { error: 'Nie możesz odebrać roli właściciela sobie.' }
  const managers = on ? [...new Set([...firm.managerIds, memberId])] : firm.managerIds.filter((m) => m !== memberId)
  await payload.update({ collection: 'puls-firms', id: firm.id, data: { managers }, overrideAccess: true })
  payload.logger.info(`PULS: ${user?.email} ${on ? 'nadał' : 'odebrał'} rolę właściciela osobie ${memberId} w firmie ${firm.id}`)
  revalidatePath(`/puls/${firm.id}/ustawienia`)
  return { ok: true }
}

// ---------- ustawienia ----------

/** Ustawienia z formularza: tylko znane pola, przycięte teksty, poprawne odwołania. */
function sanitizeSettings(input: Settings): Settings {
  const s = normalizeSettings(input)
  const departments = s.departments.slice(0, 12).map((d, i) => {
    const unit = clean(d.unit, 30)
    return { key: clean(d.key, 20) || `d${i + 1}`, name: clean(d.name, 60) || `Dział ${i + 1}`, ...(unit ? { unit } : {}) }
  })
  const deptKeys = new Set(departments.map((d) => d.key))
  const components = s.components.slice(0, 300).map((c) => ({
    id: clean(c.id, 40) || uid(),
    name: clean(c.name, 80) || 'Bez nazwy',
    kind: c.kind === 'revenue' ? ('revenue' as const) : ('cost' as const),
    department: deptKeys.has(c.department) ? c.department : SHARED,
    ...(clean(c.group, 60) ? { group: clean(c.group, 60) } : {}),
    ...(c.negative ? { negative: true } : {}),
  }))
  const compIds = new Set(components.map((c) => c.id))
  const rules: Rule[] = s.rules
    .slice(0, 2000)
    .map((r) => ({ id: clean(r.id, 40) || uid(), match: clean(r.match, 120), source: (IMPORT_SOURCES as readonly string[]).includes(r.source) ? r.source : ('any' as const), component: clean(r.component, 40) }))
    .filter((r) => r.match && compIds.has(r.component))
  const split: Record<string, number> = {}
  for (const d of departments) {
    const v = Number(s.split?.[d.key])
    if (Number.isFinite(v) && v > 0) split[d.key] = Math.min(1000, Math.round(v * 100) / 100)
  }
  const mappings: Settings['mappings'] = {}
  for (const src of IMPORT_SOURCES) {
    const m = s.mappings?.[src]
    if (m && typeof m.amountCol === 'string') mappings[src] = { amountCol: clean(m.amountCol, 120), textCols: (m.textCols ?? []).slice(0, 6).map((t) => clean(t, 120)) }
  }
  const cash = Array.isArray(s.cash)
    ? s.cash
        .slice(0, 60)
        .map((c) => ({ type: (['account', 'in', 'out'] as const).includes(c.type) ? c.type : ('out' as const), name: clean(c.name, 80) }))
        .filter((c) => c.name)
    : undefined
  return { departments, components, rules, split, mappings, ...(cash ? { cash } : {}) }
}

export async function saveSettingsAction(firmId: number, name: string, settings: Settings): Promise<ActionResult> {
  const { user, payload } = await pulsContext()
  const firm = await getFirm(payload, user, firmId)
  if (!firm) return { error: 'Brak dostępu do tej firmy.' }
  const n = clean(name, 120) || firm.name
  await payload.update({ collection: 'puls-firms', id: firm.id, data: { name: n, settings: sanitizeSettings(settings) }, overrideAccess: true })
  revalidatePath(`/puls/${firm.id}`, 'layout')
  return { ok: true, message: 'Zapisano ustawienia.' }
}

// ---------- dane miesiąca ----------

/**
 * Wpisy ręczne: jedna lub kilka kwot na składnik (np. faktura za I i II połowę miesiąca), które się sumują.
 * Także liczba sztuk działu (`qty:<dział>`, np. paczek). Zastępuje poprzednie wpisy ręczne tego miesiąca.
 */
export async function saveManualAction(firmId: number, month: string, amounts: Record<string, number | null | (number | null)[]>): Promise<ActionResult> {
  const { user, payload } = await pulsContext()
  const firm = await getFirm(payload, user, firmId)
  if (!firm) return { error: 'Brak dostępu do tej firmy.' }
  if (!isMonth(month)) return { error: 'Niepoprawny miesiąc.' }
  const ids = new Set([...firm.settings.components.map((c) => c.id), ...firm.settings.departments.filter((d) => d.unit).map((d) => qtyId(d.key))])
  const manual: Line[] = []
  for (const [component, value] of Object.entries(amounts ?? {})) {
    if (!ids.has(component)) continue
    for (const v of (Array.isArray(value) ? value : [value]).slice(0, 10)) {
      const amount = money(v)
      if (amount == null || amount === 0) continue
      manual.push({ id: uid(), component, amount, source: 'manual' })
    }
  }
  const data = await getMonth(payload, firm.id, month)
  data.lines = [...data.lines.filter((l) => l.source !== 'manual'), ...manual]
  await saveMonth(payload, firm.id, data)
  revalidatePath(`/puls/${firm.id}`, 'layout')
  return { ok: true, message: 'Zapisano kwoty.' }
}

export type ImportPayload = {
  firmId: number
  month: string
  source: ImportSource
  fileName: string
  mapping: Mapping
  rows: { text: string; amount: number; component: string }[]
  /** Nowe reguły „zapamiętaj przypisanie” z ekranu importu. */
  newRules: { match: string; component: string }[]
  /** true: usuń wcześniejszy import tego samego rodzaju w tym miesiącu (ponowne wczytanie poprawionego raportu). */
  replace: boolean
}

export async function importAction(input: ImportPayload): Promise<ActionResult> {
  const { user, payload } = await pulsContext()
  const firm = await getFirm(payload, user, input?.firmId)
  if (!firm) return { error: 'Brak dostępu do tej firmy.' }
  if (!isMonth(input.month)) return { error: 'Wybierz miesiąc.' }
  if (!(IMPORT_SOURCES as readonly string[]).includes(input.source)) return { error: 'Wybierz rodzaj raportu.' }
  if (!Array.isArray(input.rows) || input.rows.length === 0) return { error: 'Brak wierszy do zapisania.' }
  if (input.rows.length > MAX_LINES) return { error: `Za dużo wierszy (maks. ${MAX_LINES}).` }
  const ids = new Set(firm.settings.components.map((c) => c.id))
  const missing = input.rows.filter((r) => !ids.has(r.component)).length
  if (missing) return { error: `Przypisz jeszcze ${missing} wierszy do składnika (albo pomiń je).` }

  const importId = uid()
  const lines: Line[] = input.rows
    .map((r) => ({ id: uid(), component: r.component, amount: money(r.amount) ?? 0, source: input.source, text: clean(r.text, 200), importId }))
    .filter((l) => l.amount !== 0)
  const data = await getMonth(payload, firm.id, input.month)
  if (input.replace) {
    data.lines = data.lines.filter((l) => l.source !== input.source)
    data.imports = data.imports.filter((i) => i.source !== input.source)
  }
  data.lines.push(...lines)
  data.imports.push({
    id: importId,
    source: input.source,
    fileName: clean(input.fileName, 160),
    at: new Date().toISOString(),
    rows: lines.length,
    total: Math.round(lines.reduce((a, l) => a + l.amount, 0) * 100) / 100,
  })
  await saveMonth(payload, firm.id, data)

  // Zapamiętane przypisania i kolumny: następny raport tego rodzaju przypisze się sam
  const settings = { ...firm.settings }
  const known = new Set(settings.rules.map((r) => `${r.source}|${r.match.toLowerCase()}`))
  for (const r of input.newRules ?? []) {
    const match = clean(r.match, 120)
    if (!match || !ids.has(r.component) || known.has(`${input.source}|${match.toLowerCase()}`)) continue
    known.add(`${input.source}|${match.toLowerCase()}`)
    settings.rules = [...settings.rules, { id: uid(), match, source: input.source, component: r.component }]
  }
  settings.mappings = { ...settings.mappings, [input.source]: input.mapping }
  await payload.update({ collection: 'puls-firms', id: firm.id, data: { settings: sanitizeSettings(settings) }, overrideAccess: true })
  revalidatePath(`/puls/${firm.id}`, 'layout')
  return { ok: true, message: `Zapisano ${lines.length} wierszy.` }
}

export async function deleteImportAction(firmId: number, month: string, importId: string): Promise<ActionResult> {
  const { user, payload } = await pulsContext()
  const firm = await getFirm(payload, user, firmId)
  if (!firm || !isMonth(month)) return { error: 'Brak dostępu do tej firmy.' }
  const data = await getMonth(payload, firm.id, month)
  data.lines = data.lines.filter((l) => l.importId !== importId)
  data.imports = data.imports.filter((i) => i.id !== importId)
  await saveMonth(payload, firm.id, data)
  revalidatePath(`/puls/${firm.id}`, 'layout')
  return { ok: true }
}

export async function reassignLineAction(firmId: number, month: string, lineId: string, component: string): Promise<ActionResult> {
  const { user, payload } = await pulsContext()
  const firm = await getFirm(payload, user, firmId)
  if (!firm || !isMonth(month)) return { error: 'Brak dostępu do tej firmy.' }
  if (!firm.settings.components.some((c) => c.id === component)) return { error: 'Nie ma takiego składnika.' }
  const data = await getMonth(payload, firm.id, month)
  const line = data.lines.find((l) => l.id === lineId)
  if (!line) return { error: 'Nie znaleziono wiersza.' }
  line.component = component
  await saveMonth(payload, firm.id, data)
  revalidatePath(`/puls/${firm.id}`, 'layout')
  return { ok: true }
}

// ---------- połączenie z Saldeo Smart ----------

export async function saveSaldeoAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { user, payload } = await pulsContext()
  const firm = await getFirm(payload, user, fd.get('firmId'))
  if (!firm) return { error: 'Brak dostępu do tej firmy.' }
  const doc = await payload.findByID({ collection: 'puls-firms', id: firm.id, overrideAccess: true, depth: 0, showHiddenFields: true })
  const prev = ((doc as { saldeo?: SaldeoStored }).saldeo ?? {}) as SaldeoStored
  if (fd.get('remove') === '1') {
    await payload.update({ collection: 'puls-firms', id: firm.id, data: { saldeo: {} }, overrideAccess: true })
    revalidatePath(`/puls/${firm.id}/ustawienia`)
    return { ok: true, message: 'Usunięto dane połączenia z Saldeo.' }
  }
  // Nazwy pól celowo nie wyglądają na login/hasło, żeby przeglądarka nie wpisywała tam zapisanych danych
  const username = clean(fd.get('saldeoAccount'), 120)
  const companyId = clean(fd.get('saldeoCompany'), 120)
  const token = String(fd.get('saldeoKey') ?? '').trim()
  if (!username) return { error: 'Podaj login do Saldeo Smart (adres e-mail, którym się logujesz).' }
  if (!companyId) return { error: 'Podaj identyfikator firmy w Saldeo (skrócona nazwa firmy).' }
  if (!token && !prev.token) return { error: 'Wklej token API z Saldeo Smart.' }
  if (token && (token.length < 8 || token.length > 500 || /\s/.test(token))) return { error: 'Token wygląda na niepełny. Skopiuj go jeszcze raz w całości.' }
  if (token && (await isOwnPassword(payload, user!.id as number, token)))
    return { error: 'To jest hasło do Twojego konta w Pulsie (wpisała je przeglądarka), a nie token. Nie zapisaliśmy go. Wklej token skopiowany z Saldeo.' }
  const next: SaldeoStored = {
    username,
    companyId,
    token: token ? encryptSecret(token, payload.secret) : prev.token,
    tokenEnd: token ? token.slice(-4) : prev.tokenEnd,
    savedAt: new Date().toISOString(),
  }
  await payload.update({ collection: 'puls-firms', id: firm.id, data: { saldeo: next }, overrideAccess: true })
  payload.logger.info(`PULS: ${user?.email} zapisał połączenie z Saldeo dla firmy ${firm.id}`)
  revalidatePath(`/puls/${firm.id}/ustawienia`)
  return { ok: true, message: 'Zapisano. Token jest zaszyfrowany i nie będzie już nigdzie wyświetlany.' }
}

// ---------- połączenie z KSeF ----------

export async function saveKsefAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { user, payload } = await pulsContext()
  const firm = await getFirm(payload, user, fd.get('firmId'))
  if (!firm) return { error: 'Brak dostępu do tej firmy.' }
  const doc = await payload.findByID({ collection: 'puls-firms', id: firm.id, overrideAccess: true, depth: 0 })
  const prev = ((doc as { ksef?: KsefStored }).ksef ?? {}) as KsefStored
  if (fd.get('remove') === '1') {
    await payload.update({ collection: 'puls-firms', id: firm.id, data: { ksef: {} }, overrideAccess: true })
    revalidatePath(`/puls/${firm.id}/ustawienia`)
    return { ok: true, message: 'Usunięto token KSeF. Unieważnij go też w Aplikacji Podatnika KSeF.' }
  }
  const nip = clean(fd.get('ksefNip'), 20).replace(/^PL/i, '').replace(/[\s-]/g, '')
  const token = String(fd.get('ksefKey') ?? '').trim()
  if (!isValidNip(nip)) return { error: 'Podaj poprawny NIP firmy (10 cyfr).' }
  if (!token && !prev.token) return { error: 'Wklej token KSeF.' }
  if (token && (token.length < 16 || token.length > 1000 || /\s/.test(token))) return { error: 'Token wygląda na niepełny. Skopiuj go jeszcze raz w całości.' }
  if (token && (await isOwnPassword(payload, user!.id as number, token)))
    return { error: 'To jest hasło do Twojego konta w Pulsie (wpisała je przeglądarka), a nie token. Nie zapisaliśmy go. Wklej token skopiowany z KSeF.' }
  const next: KsefStored = {
    nip,
    token: token ? encryptSecret(token, payload.secret) : prev.token,
    tokenEnd: token ? token.slice(-4) : prev.tokenEnd,
    savedAt: new Date().toISOString(),
  }
  await payload.update({ collection: 'puls-firms', id: firm.id, data: { ksef: next }, overrideAccess: true })
  payload.logger.info(`PULS: ${user?.email} zapisał token KSeF dla firmy ${firm.id}`)
  revalidatePath(`/puls/${firm.id}/ustawienia`)
  return { ok: true, message: 'Zapisano. Token jest zaszyfrowany i nie będzie już nigdzie wyświetlany.' }
}

// ---------- gotówka ----------

export async function saveCashAction(firmId: number, month: string, rows: CashRow[]): Promise<ActionResult> {
  const { user, payload } = await pulsContext()
  const firm = await getFirm(payload, user, firmId)
  if (!firm) return { error: 'Brak dostępu do tej firmy.' }
  if (!isMonth(month)) return { error: 'Niepoprawny miesiąc.' }
  const clean_ = (Array.isArray(rows) ? rows : [])
    .slice(0, 80)
    .map((r) => ({
      id: clean(r?.id, 40) || uid(),
      type: (['account', 'in', 'out'] as const).includes(r?.type) ? r.type : ('out' as const),
      name: clean(r?.name, 80),
      amount: r?.amount == null ? null : money(r.amount),
    }))
    .filter((r) => r.name)
  await saveCash(payload, firm.id, month, clean_)
  revalidatePath(`/puls/${firm.id}/gotowka`)
  return { ok: true, message: 'Zapisano.' }
}

// ---------- tłumacz importu: ponowne przypisanie ----------

/**
 * Przypisuje na nowo wczytane wiersze (z plików, nie wpisy ręczne) według aktualnych reguł.
 * Wiersz, do którego żadna reguła nie pasuje, zostaje tam, gdzie był.
 */
export async function reapplyRulesAction(firmId: number, months: string[]): Promise<ActionResult> {
  const { user, payload } = await pulsContext()
  const firm = await getFirm(payload, user, firmId)
  if (!firm) return { error: 'Brak dostępu do tej firmy.' }
  const all = await monthsWithData(payload, firm.id)
  const list = (Array.isArray(months) && months.length ? months : all).filter((m) => isMonth(m) && all.includes(m)).slice(0, 36)
  let changed = 0
  for (const month of list) {
    const data = await getMonth(payload, firm.id, month)
    const res = reapplyRulesCore(firm.settings, data.lines)
    if (!res.changed) continue
    changed += res.changed
    await saveMonth(payload, firm.id, { ...data, lines: res.lines })
  }
  revalidatePath(`/puls/${firm.id}`, 'layout')
  return { ok: true, message: changed ? `Przypisano na nowo ${changed} ${changed === 1 ? 'wiersz' : changed < 5 ? 'wiersze' : 'wierszy'}.` : 'Wszystkie wczytane wiersze już są zgodne z regułami.' }
}

/**
 * Układ z arkusza jednym kliknięciem: zapisuje działy, pozycje, reguły i gotówkę z szablonu,
 * a potem przypisuje na nowo wszystkie wczytane wiersze według reguł.
 */
export async function applyTemplateAction(firmId: number): Promise<ActionResult> {
  const { user, payload } = await pulsContext()
  const firm = await getFirm(payload, user, firmId)
  if (!firm) return { error: 'Brak dostępu do tej firmy.' }
  const t = courierTemplate()
  // Zapamiętane kolumny plików zostają (to wybór kolumn z Saldeo, niezależny od układu)
  const next = sanitizeSettings({ ...t, mappings: firm.settings.mappings })
  await payload.update({ collection: 'puls-firms', id: firm.id, data: { settings: next }, overrideAccess: true })
  let changed = 0
  let left = 0
  const ids = new Set(next.components.map((c) => c.id))
  for (const month of await monthsWithData(payload, firm.id)) {
    const data = await getMonth(payload, firm.id, month)
    const res = reapplyRulesCore(next, data.lines)
    left += res.lines.filter((l) => !ids.has(l.component) && !l.component.startsWith('qty:')).length
    if (!res.changed) continue
    changed += res.changed
    await saveMonth(payload, firm.id, { ...data, lines: res.lines })
  }
  payload.logger.info(`PULS: ${user?.email} wczytał układ z arkusza dla firmy ${firm.id}`)
  revalidatePath(`/puls/${firm.id}`, 'layout')
  return {
    ok: true,
    message: `Gotowe: działy Serwis kurierski, Operacje magazynowe i Administracja są zapisane. Przypisano ${changed} wczytanych wierszy.${left ? ` ${left} wierszy bez pasującej reguły: przypisz je w „Dane miesiąca” albo wczytaj plik ponownie z opcją „Zastąp”.` : ''}`,
  }
}

// ---------- teksty ekranów (administrator platformy) ----------

/** Zapis tekstów Pulsu: tylko administrator platformy; zmiany widać od razu we wszystkich firmach. */
export async function savePulsTextsAction(overrides: Record<string, string>): Promise<ActionResult> {
  const { user, payload, admin } = await pulsContext()
  if (!user || !admin) return { error: 'Teksty Pulsu zmienia tylko administrator platformy.' }
  const clean = cleanOverrides(overrides)
  await payload.updateGlobal({ slug: 'puls-texts', data: { overrides: clean }, overrideAccess: true })
  revalidatePath('/puls', 'layout')
  const n = Object.keys(clean).length
  return { ok: true, message: n ? `Zapisano. Zmienione teksty: ${n}.` : 'Zapisano. Wszystkie teksty są oryginalne.' }
}
