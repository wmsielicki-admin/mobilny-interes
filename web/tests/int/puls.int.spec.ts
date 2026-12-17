import zlib from 'node:zlib'
import type { Payload } from 'payload'
import { getPayload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { cashSummary, compute, prevMonth, shares } from '@/lib/puls/calc'
import { courierTemplate } from '@/lib/puls/templates'
import { detectHeaderRow, extractRows, guessMapping, headerNames, matchRule, parseAmount, parseCsv, parseXlsx, readTable, splitAmounts } from '@/lib/puls/parse'
import { decryptSecret, encryptSecret, ksefPublic, saldeoPublic } from '@/lib/puls/secret'
import { canManage, getFirm, isOwnPassword, listFirms, pulsGate, type PulsUser } from '@/lib/puls/server'
import { checkPassword, createAccount, createResetToken, hashPassword, loadAccount, loginWithPassword, readSession, resetPassword, signSession, toPulsUser } from '@/lib/puls/auth'
import { safeNext } from '@/app/(puls)/puls/_components/safeNext'
import { adminRedirect } from '@/components/admin/TwoFactorGate'
import { SHARED, normalizeSettings, payrollComponent, qtyId, type Settings } from '@/lib/puls/types'

const settings: Settings = {
  departments: [
    { key: 'a', name: 'Magazyn' },
    { key: 'b', name: 'Transport' },
  ],
  components: [
    { id: 'a-rev', name: 'Usługi', kind: 'revenue', department: 'a' },
    { id: 'a-staff', name: 'Płace', kind: 'cost', department: 'a' },
    { id: 'b-rev', name: 'Przewozy', kind: 'revenue', department: 'b' },
    { id: 'rent', name: 'Czynsz', kind: 'cost', department: SHARED },
  ],
  rules: [
    { id: 'r1', match: 'Randstad', source: 'invoices', component: 'a-staff' },
    { id: 'r2', match: 'Czynsz hala', source: 'any', component: 'rent' },
    { id: 'r3', match: 'Czynsz', source: 'any', component: 'a-staff' },
  ],
  split: { a: 75, b: 25 },
  mappings: {},
}

describe('Puls: obliczenia', () => {
  it('liczy przychód, koszt, wynik i rentowność działów z podziałem kosztów wspólnych', () => {
    const r = compute(settings, [
      { id: '1', component: 'a-rev', amount: 10000, source: 'manual' },
      { id: '2', component: 'a-staff', amount: 4000, source: 'payroll' },
      { id: '3', component: 'b-rev', amount: 5000, source: 'revenue' },
      { id: '4', component: 'rent', amount: 2000, source: 'invoices' },
      { id: '5', component: 'usuniety', amount: 99, source: 'invoices' },
    ])
    const [a, b] = r.departments
    expect(a.costShared).toBe(1500)
    expect(a.cost).toBe(5500)
    expect(a.result).toBe(4500)
    expect(a.margin).toBe(45)
    expect(b.cost).toBe(500)
    expect(b.margin).toBe(90)
    expect(r.totals).toEqual({ revenue: 15000, cost: 6000, result: 9000, margin: 60 })
    expect(r.unassigned).toBe(99)
  })

  it('dzieli po równo, gdy udziały są puste, i nie liczy rentowności bez przychodu', () => {
    const s = { ...settings, split: {} }
    expect(shares(s)).toEqual({ a: 0.5, b: 0.5 })
    const r = compute(s, [{ id: '1', component: 'rent', amount: 100, source: 'manual' }])
    expect(r.departments[0].margin).toBeNull()
    expect(r.totals.result).toBe(-100)
  })

  it('przesuwa miesiące przez granicę roku', () => {
    expect(prevMonth('2026-01')).toBe('2025-12')
    expect(prevMonth('2026-12', -1)).toBe('2027-01')
  })

  it('uzupełnia niepełne ustawienia', () => {
    const s = normalizeSettings({ departments: [] })
    expect(s.departments).toHaveLength(3)
    expect(s.rules).toEqual([])
  })
})

describe('Puls: odczyt raportów', () => {
  it('czyta kwoty w zapisie polskim i angielskim', () => {
    expect(parseAmount('1 234,56')).toBe(1234.56)
    expect(parseAmount('1.234,56 zł')).toBe(1234.56)
    expect(parseAmount('1,234.56')).toBe(1234.56)
    expect(parseAmount('-120,5')).toBe(-120.5)
    expect(parseAmount('(120,00)')).toBe(-120)
    expect(parseAmount('1 000 000')).toBe(1000000)
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('')).toBeNull()
  })

  it('czyta CSV ze średnikiem i cudzysłowami, wykrywa nagłówek i pomija podsumowania', () => {
    const csv = 'Zestawienie faktur;;\n;;\nKontrahent;Opis;Netto\n"Randstad Polska; Sp. z o.o.";Agencja;"12 000,00"\nWynajem Hala sp.j.;Czynsz hala;5000\nRazem;;17000\n'
    const rows = parseCsv(csv)
    const h = detectHeaderRow(rows)
    expect(h).toBe(1)
    const headers = headerNames(rows[h])
    const m = guessMapping(headers, 'invoices')
    expect(m.amountCol).toBe('Netto')
    expect(m.textCols[0]).toBe('Kontrahent')
    const out = extractRows(rows, h, m)
    expect(out).toHaveLength(2)
    expect(out[0]).toMatchObject({ key: 'Randstad Polska; Sp. z o.o.', amount: 12000 })
  })

  it('dopasowuje regułę najdłuższym tekstem, bez wielkości liter i polskich znaków', () => {
    expect(matchRule('RANDSTAD POLSKA · agencja', settings.rules, 'invoices')?.id).toBe('r1')
    expect(matchRule('Randstad', settings.rules, 'payroll')).toBeNull()
    expect(matchRule('Najem · czynsz HALA nr 2', settings.rules, 'invoices')?.id).toBe('r2')
    expect(matchRule('Czynsz biuro', settings.rules, 'invoices')?.id).toBe('r3')
  })

  it('czyta plik .xlsx (wspólne teksty, liczby, kompresja)', async () => {
    const files: Record<string, string> = {
      'xl/workbook.xml': '<workbook><sheets><sheet name="Faktury" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/sharedStrings.xml': '<sst><si><t>Kontrahent</t></si><si><t>Netto</t></si><si><r><t>Agencja </t></r><r><t>A&amp;B</t></r></si></sst>',
      'xl/worksheets/sheet1.xml':
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2"><v>1500.5</v></c></row></sheetData></worksheet>',
    }
    const wb = await parseXlsx(zip(files))
    expect(wb.sheets[0].name).toBe('Faktury')
    expect(wb.sheets[0].rows).toEqual([
      ['Kontrahent', '', 'Netto'],
      ['Agencja A&B', '', '1500.5'],
    ])
    const viaName = await readTable('raport.xlsx', zip(files).buffer as ArrayBuffer)
    expect(viaName.sheets).toHaveLength(1)
  })

  it('odrzuca PDF i stary .xls z jasną podpowiedzią', async () => {
    await expect(readTable('raport.pdf', new ArrayBuffer(4))).rejects.toThrow(/xlsx/)
    await expect(readTable('raport.xls', new ArrayBuffer(4))).rejects.toThrow(/xlsx/)
  })
})

describe('Puls: układ z arkusza (grupy, minusy, paczki, gotówka)', () => {
  const t = courierTemplate()
  it('szablon ma trzy działy, paczki w magazynie i poprawne reguły', () => {
    expect(t.departments.map((d) => d.name)).toEqual(['Serwis kurierski', 'Operacje magazynowe', 'Administracja'])
    expect(t.departments.find((d) => d.key === 'magazyn')?.unit).toBe('paczki')
    const ids = new Set(t.components.map((c) => c.id))
    expect(ids.size).toBe(t.components.length)
    expect(t.components.length).toBeGreaterThan(60)
    expect(t.rules.every((r) => ids.has(r.component))).toBe(true)
    expect(t.cash?.map((c) => c.name)).toContain('ZUS')
    expect(normalizeSettings(t).components.length).toBe(t.components.length)
  })
  it('pozycje na minus pomniejszają sumę, paczki dają przychód i koszt na sztukę', () => {
    const red = t.components.find((c) => c.name === 'Redukcja dla kuriera')!
    const prow = t.components.find((c) => c.name === 'Prowizja pure')!
    const zebry = t.components.find((c) => c.name === 'Zebry')!
    const przew = t.components.find((c) => c.name === 'Prowizja pure (przewoźnicy)')!
    const hs = t.components.find((c) => c.name === 'Handling stały')!
    const czynsz = t.components.find((c) => c.name === 'Czynsz')!
    const r = compute(t, [
      { id: '1', component: prow.id, amount: 100000, source: 'manual' },
      { id: '2', component: red.id, amount: 2000, source: 'manual' },
      { id: '3', component: przew.id, amount: 60000, source: 'manual' },
      { id: '4', component: zebry.id, amount: 1500, source: 'invoices' },
      { id: '5', component: hs.id, amount: 50000, source: 'manual' },
      { id: '6', component: czynsz.id, amount: 30000, source: 'manual' },
      { id: '7', component: qtyId('magazyn'), amount: 552594, source: 'manual' },
      { id: '8', component: qtyId('magazyn'), amount: 491417, source: 'manual' },
    ])
    const k = r.departments.find((d) => d.key === 'kurier')!
    expect(k.revenue).toBe(98000)
    expect(k.costDirect).toBe(58500)
    expect(k.components.find((c) => c.id === zebry.id)).toMatchObject({ amount: -1500, group: 'Kompensaty' })
    const m = r.departments.find((d) => d.key === 'magazyn')!
    expect(m.volume).toBe(1044011)
    expect(m.costPerUnit).toBeCloseTo(30000 / 1044011, 4)
    expect(m.revenuePerUnit).toBeCloseTo(50000 / 1044011, 4)
    expect(r.departments.find((d) => d.key === 'kurier')!.volume).toBeNull()
    expect(r.unassigned).toBe(0)
  })
  it('eksport faktur z Saldeo: kontrahent i opis, kwota netto (nie NIP, nie VAT)', () => {
    const m = guessMapping(['Numer dokumentu', 'Data wystawienia', 'NIP kontrahenta', 'Kontrahent', 'Kategoria', 'Opis', 'Kwota VAT', 'Wartość netto', 'Wartość brutto'], 'invoices')
    expect(m.amountCol).toBe('Wartość netto')
    expect(m.textCols).toEqual(['Kontrahent', 'Opis', 'Kategoria'])
  })
  it('dwie faktury w jednym polu sumują się', () => {
    expect(splitAmounts('12 000 + 13 500,50')).toEqual([12000, 13500.5])
    expect(splitAmounts('1 234,56')).toEqual([1234.56])
    expect(splitAmounts('')).toEqual([])
  })
  it('gotówka: konta + wpływy − wypłaty = zostaje', () => {
    expect(cashSummary([
      { id: 'a', type: 'account', name: 'ERSTE', amount: 100000 },
      { id: 'b', type: 'account', name: 'PKO', amount: 20000.5 },
      { id: 'c', type: 'in', name: 'Wpływ', amount: 50000 },
      { id: 'd', type: 'out', name: 'ZUS', amount: 30000 },
      { id: 'e', type: 'out', name: 'Przewoźnicy', amount: null },
    ])).toEqual({ accounts: 120000.5, inflow: 50000, available: 170000.5, outflow: 30000, left: 140000.5 })
  })
})

describe('Puls: pracownicy z list płac', () => {
  it('przypisanie do działu wybiera pozycję płac działu', () => {
    const s = courierTemplate()
    const name = (dept: string) => s.components.find((c) => c.id === payrollComponent(s, dept))?.name
    expect(name(s.departments[0].key)).toBe('Pracownicy serwisu kurierskiego')
    expect(name(s.departments[1].key)).toBe('Pracownicy magazynowi')
    expect(name(s.departments[2].key)).toBe('Pracownicy administracji')
  })
  it('pracownik dopasowany całymi słowami, inni pracownicy bez zmian', () => {
    const rules = [
      { id: 'a', match: 'Nowak Jan', source: 'payroll' as const, component: 'x' },
      { id: 'b', match: 'Orange', source: 'invoices' as const, component: 'y' },
    ]
    expect(matchRule('NOWAK JAN · Magazynier', rules, 'payroll')?.id).toBe('a')
    expect(matchRule('Nowak Janina', rules, 'payroll')).toBeNull()
    expect(matchRule('Nowak Jan', rules, 'invoices')).toBeNull()
    expect(matchRule('Orange Polska', rules, 'invoices')?.id).toBe('b')
  })
})

describe('Puls: token Saldeo', () => {
  it('szyfruje token i nie oddaje go do przeglądarki', () => {
    const box = encryptSecret('tajny-token-1234', 'sekret')
    expect(box).not.toContain('tajny')
    expect(decryptSecret(box, 'sekret')).toBe('tajny-token-1234')
    expect(decryptSecret(box, 'inny')).toBeNull()
    const pub = saldeoPublic({ username: 'a@b.pl', companyId: 'X', token: box, tokenEnd: '1234' })
    expect(pub).toEqual({ username: 'a@b.pl', companyId: 'X', hasToken: true, tokenEnd: '1234', savedAt: null })
    expect(JSON.stringify(pub)).not.toContain(box)
    const k = ksefPublic({ nip: '5261040828', token: box, tokenEnd: 'abcd' })
    expect(k).toEqual({ nip: '5261040828', hasToken: true, tokenEnd: 'abcd', savedAt: null })
    expect(JSON.stringify(k)).not.toContain(box)
  })
})

describe('Puls: własne konta i kod logowania', () => {
  const u = (over: Partial<PulsUser> = {}): PulsUser => ({ id: 2, email: 'a@b.pl', name: '', superadmin: false, totpEnabled: false, codePending: false, ...over })
  it('bez sesji logowanie, z niepotwierdzonym kodem /puls/kod (także superadministrator)', () => {
    expect(pulsGate(null, '/puls')).toBe('/puls/logowanie')
    expect(pulsGate(u({ totpEnabled: true, codePending: true }), '/puls/3')).toBe('/puls/kod?next=%2Fpuls%2F3')
    expect(pulsGate(u({ superadmin: true, totpEnabled: true, codePending: true }), '/puls')).toBe('/puls/kod?next=%2Fpuls')
    expect(pulsGate(u({ totpEnabled: true }), '/puls/3')).toBeNull()
  })
  it('panel /admin nie odsyła już do Pulsu', () => {
    expect(adminRedirect('/puls')).toBe('/admin')
    expect(adminRedirect('//evil.com')).toBe('/admin')
    expect(adminRedirect('/admin/collections/users')).toBe('/admin/collections/users')
  })
  it('po kodzie wraca tylko na strony Pulsu', () => {
    expect(safeNext('/puls/3/ustawienia')).toBe('/puls/3/ustawienia')
    expect(safeNext('//evil.com')).toBe('/puls')
    expect(safeNext('/admin')).toBe('/puls')
    expect(safeNext(undefined)).toBe('/puls')
  })
  it('sesja: podpis, wygaśnięcie, podrobienie', () => {
    const v = signSession({ a: 5, v: 1, c: 1, exp: Date.now() + 60_000 }, 'sekret')
    expect(readSession(v, 'sekret')?.a).toBe(5)
    expect(readSession(v, 'inny-sekret')).toBeNull()
    const [body, sig] = v.split('.')
    const forged = Buffer.from(JSON.stringify({ a: 1, v: 1, c: 1, exp: Date.now() + 60_000 })).toString('base64url')
    expect(readSession(`${forged}.${sig}`, 'sekret')).toBeNull()
    expect(readSession(`${body}.x${sig}`, 'sekret')).toBeNull()
    expect(readSession(signSession({ a: 5, v: 1, c: 1, exp: Date.now() - 1 }, 'sekret'), 'sekret')).toBeNull()
  })
  it('hasło: nowy format i oba stare formaty Payload', async () => {
    const h = await hashPassword('Haslo-Testowe-1')
    expect(await checkPassword(h, 'Haslo-Testowe-1')).toBe(true)
    expect(await checkPassword(h, 'zle')).toBe(false)
    const crypto = await import('node:crypto')
    const legacy = { salt: 'abc', hash: crypto.pbkdf2Sync('stare', 'abc', 25000, 512, 'sha256').toString('hex') }
    expect(await checkPassword(legacy, 'stare')).toBe(true)
    const k100 = { salt: 'abc', hash: 'pbkdf2-sha256-100k-v1:' + crypto.pbkdf2Sync('nowsze', 'abc', 100000, 32, 'sha256').toString('hex') }
    expect(await checkPassword(k100, 'nowsze')).toBe(true)
  })
})

describe('Puls: dostęp do firm', () => {
  let payload: Payload
  const ids: { firm?: number; member?: number; other?: number } = {}
  const emails = ['puls-member@test.local', 'puls-other@test.local']
  const asUser = async (id: number, codeOk = true) => toPulsUser((await loadAccount(payload, id))!, codeOk)
  beforeAll(async () => {
    payload = await getPayload({ config })
    for (const email of emails) await payload.delete({ collection: 'puls-accounts', where: { email: { equals: email } }, overrideAccess: true })
    const member = await createAccount(payload, emails[0], 'Członek')
    const other = await createAccount(payload, emails[1], '')
    await payload.update({ collection: 'puls-accounts', id: member.id, data: await hashPassword('password123'), overrideAccess: true })
    const firm = await payload.create({ collection: 'puls-firms', data: { name: 'Test Puls', members: [member.id], settings }, overrideAccess: true })
    Object.assign(ids, { firm: firm.id, member: member.id, other: other.id })
  })
  afterAll(async () => {
    if (ids.firm) {
      await payload.delete({ collection: 'puls-months', where: { firm: { equals: ids.firm } }, overrideAccess: true })
      await payload.delete({ collection: 'puls-firms', id: ids.firm, overrideAccess: true })
    }
    for (const email of emails) await payload.delete({ collection: 'puls-accounts', where: { email: { equals: email } }, overrideAccess: true })
  })

  it('członek widzi swoją firmę, obca osoba nie', async () => {
    const member = await asUser(ids.member!)
    const other = await asUser(ids.other!)
    expect((await getFirm(payload, member, ids.firm))?.name).toBe('Test Puls')
    expect(await getFirm(payload, other, ids.firm)).toBeNull()
    expect(await getFirm(payload, null, ids.firm)).toBeNull()
    expect((await listFirms(payload, other)).map((f) => f.id)).not.toContain(ids.firm)
    expect((await listFirms(payload, { ...other, superadmin: true })).map((f) => f.id)).toContain(ids.firm)
  })

  it('członek bez potwierdzonego kodu nie ma dostępu do danych', async () => {
    const pending = { ...(await asUser(ids.member!)), totpEnabled: true, codePending: true }
    expect(await getFirm(payload, pending, ids.firm)).toBeNull()
    expect(await listFirms(payload, pending)).toEqual([])
  })

  it('właściciel zarządza osobami, zwykły członek nie; właściciel musi mieć dostęp', async () => {
    const member = await asUser(ids.member!)
    const firm = (await getFirm(payload, member, ids.firm))!
    expect(canManage(member, firm)).toBe(false)
    await payload.update({ collection: 'puls-firms', id: ids.firm!, data: { managers: [ids.member!, ids.other!] }, overrideAccess: true })
    const owned = (await getFirm(payload, member, ids.firm))!
    expect(owned.managerIds).toEqual([ids.member])
    expect(canManage(member, owned)).toBe(true)
    expect(canManage(null, owned)).toBe(false)
  })

  it('logowanie: dobre hasło, złe hasło, blokada po 5 próbach', async () => {
    expect((await loginWithPassword(payload, 'PULS-MEMBER@test.local', 'password123')).ok).toBe(true)
    expect((await loginWithPassword(payload, emails[0], 'zle')).ok).toBe(false)
    expect((await loginWithPassword(payload, 'nikt@test.local', 'password123')).ok).toBe(false)
    for (let i = 0; i < 4; i++) await loginWithPassword(payload, emails[0], 'zle')
    const locked = await loginWithPassword(payload, emails[0], 'password123')
    expect(locked.ok).toBe(false)
    expect(!locked.ok && locked.error).toMatch(/zablokowane/)
    await payload.update({ collection: 'puls-accounts', id: ids.member!, data: { lockUntil: null, failedLogins: 0 }, overrideAccess: true })
  })

  it('link do hasła działa raz i unieważnia stare sesje', async () => {
    const before = (await loadAccount(payload, ids.other!))!
    const token = await createResetToken(payload, ids.other!)
    const doc = await resetPassword(payload, token, 'nowe-haslo-123')
    expect(doc?.id).toBe(ids.other)
    expect(Number(doc?.sessionVersion)).toBe(Number(before.sessionVersion ?? 1) + 1)
    expect(await resetPassword(payload, token, 'inne-haslo-123')).toBeNull()
    expect((await loginWithPassword(payload, emails[1], 'nowe-haslo-123')).ok).toBe(true)
  })

  it('tłumacz: zmiana reguły przenosi wczytane wiersze (agencja do Administracji), wpisy ręczne zostają', async () => {
    const { reapplyRulesCore } = await import('@/lib/puls/reapply')
    const s2: Settings = {
      ...settings,
      components: [...settings.components, { id: 'adm-agency', name: 'Agencja (administracja)', kind: 'cost', department: 'b' }],
      rules: [{ id: 'x', match: 'Randstad', source: 'invoices', component: 'adm-agency' }],
    }
    const lines = [
      { id: '1', component: 'a-staff', amount: 100, source: 'invoices' as const, text: 'Randstad Polska' },
      { id: '2', component: 'a-staff', amount: 50, source: 'manual' as const },
      { id: '3', component: 'rent', amount: 70, source: 'invoices' as const, text: 'Inny dostawca' },
    ]
    const { lines: out, changed } = reapplyRulesCore(s2, lines)
    expect(changed).toBe(1)
    expect(out.map((l) => l.component)).toEqual(['adm-agency', 'a-staff', 'rent'])
  })

  it('rozpoznaje hasło do konta wpisane przez przeglądarkę w pole tokenu', async () => {
    expect(await isOwnPassword(payload, ids.member!, 'password123')).toBe(true)
    expect(await isOwnPassword(payload, ids.member!, 'abc123-token-z-saldeo')).toBe(false)
    expect(await isOwnPassword(payload, ids.member!, '')).toBe(false)
  })

  it('API Payload nie wydaje danych Pulsu nikomu, także administratorowi Mobilnego Interesu', async () => {
    const admin = { id: 999999, collection: 'users', roles: ['superadmin', 'admin'] }
    for (const collection of ['puls-firms', 'puls-months', 'puls-accounts'] as const) {
      await expect(payload.find({ collection, user: admin as never, overrideAccess: false })).rejects.toThrow()
    }
  })
})

/** Minimalny ZIP (deflate) do testu odczytu .xlsx. */
function zip(files: Record<string, string>): Uint8Array {
  const local: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const [name, content] of Object.entries(files)) {
    const data = zlib.deflateRawSync(Buffer.from(content))
    const n = Buffer.from(name)
    const h = Buffer.alloc(30)
    h.writeUInt32LE(0x04034b50, 0)
    h.writeUInt16LE(8, 8)
    h.writeUInt32LE(data.length, 18)
    h.writeUInt32LE(content.length, 22)
    h.writeUInt16LE(n.length, 26)
    local.push(h, n, data)
    const c = Buffer.alloc(46)
    c.writeUInt32LE(0x02014b50, 0)
    c.writeUInt16LE(8, 10)
    c.writeUInt32LE(data.length, 20)
    c.writeUInt32LE(content.length, 24)
    c.writeUInt16LE(n.length, 28)
    c.writeUInt32LE(offset, 42)
    central.push(c, n)
    offset += 30 + n.length + data.length
  }
  const cd = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 8)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(cd.length, 12)
  end.writeUInt32LE(offset, 16)
  return new Uint8Array(Buffer.concat([...local, cd, end]))
}

describe('Puls: teksty ekranów', () => {
  it('katalog tekstów jest aktualny (po zmianie ekranów: node scripts/gen-puls-texts.mjs)', async () => {
    const { execFileSync } = await import('node:child_process')
    expect(execFileSync('node', ['scripts/gen-puls-texts.mjs', '--check']).toString()).toMatch(/^OK/)
  })
  it('katalog ma napisy ze wszystkich ekranów, bez klas CSS i adresów', async () => {
    const { PULS_TEXTS } = await import('@/lib/puls/textCatalog')
    const texts = PULS_TEXTS.map(([t]) => t)
    for (const t of ['Pulpit', 'Rentowność działów', 'Wczytaj raport', 'Tłumacz importu', 'Pracownicy z list płac', 'Listy płac (Saldeo)']) expect(texts).toContain(t)
    expect(texts.some((t) => /^p-|^\/puls/.test(t))).toBe(false)
    expect(new Set(PULS_TEXTS.map(([, s]) => s)).size).toBeGreaterThan(8)
  })
  it('zmienia tylko teksty z katalogu i zachowuje spacje', async () => {
    const { cleanOverrides, swapText } = await import('@/lib/puls/texts')
    const o = cleanOverrides({ Pulpit: ' Podsumowanie ', 'Nieznany tekst': 'x', Koszty: 'Koszty', Wynik: '' })
    expect(o).toEqual({ Pulpit: 'Podsumowanie' })
    expect(swapText('  Pulpit ', o)).toBe('  Podsumowanie ')
    expect(swapText('Pulpit firmy', o)).toBeNull()
  })
})
