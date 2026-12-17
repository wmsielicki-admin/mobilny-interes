/**
 * Zbiera wszystkie napisy widoczne w Pulsie Firmy (JSX, placeholdery, etykiety, komunikaty)
 * i zapisuje je do src/lib/puls/textCatalog.ts. Uruchom po zmianie ekranów Pulsu:
 *   node scripts/gen-puls-texts.mjs        (zapis)
 *   node scripts/gen-puls-texts.mjs --check (tylko sprawdza, czy katalog jest aktualny)
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const ts = require('typescript')
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const OUT = path.join(root, 'src/lib/puls/textCatalog.ts')

const SCREENS = [
  [/\[firm\]\/page\.tsx$|TrendChart|MonthPicker/, 'Pulpit'],
  [/\[firm\]\/dane\//, 'Dane miesiąca'],
  [/\[firm\]\/wczytaj\//, 'Wczytaj raport'],
  [/\[firm\]\/gotowka\//, 'Gotówka'],
  [/\[firm\]\/ustawienia\/(Translator)/, 'Ustawienia: Tłumacz importu'],
  [/\[firm\]\/ustawienia\/(Saldeo|Ksef)/, 'Ustawienia: Saldeo i KSeF'],
  [/\[firm\]\/ustawienia\/(Members)|Forms\.tsx/, 'Ustawienia: osoby i formularze'],
  [/\[firm\]\/ustawienia\//, 'Ustawienia: działy i składniki'],
  [/logowanie|ustaw-haslo|\/kod\/|bezpieczenstwo|TwoFactor/, 'Logowanie i bezpieczeństwo'],
  [/puls\/page\.tsx$/, 'Lista firm'],
  [/actions\.ts$/, 'Komunikaty po zapisie'],
  [/lib\/puls\/types\.ts$/, 'Nazwy wspólne'],
]
const FILES = []
const walk = (d) => {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name)
    if (f.isDirectory()) walk(p)
    else if (/\.(tsx|ts)$/.test(f.name) && !/teksty\//.test(p) && !/PulsTexts/.test(f.name)) FILES.push(p)
  }
}
walk(path.join(root, 'src/app/(puls)'))
FILES.push(path.join(root, 'src/lib/puls/types.ts'))

const ATTRS = new Set(['placeholder', 'title', 'label', 'aria-label', 'hint', 'alt'])
const PROPS = new Set(['label', 'title', 'hint', 'message', 'error', 'description', 'text'])
const LABEL_OBJ = /LABELS|^SHORT$|SOURCES/

const visible = (s) =>
  /\p{L}/u.test(s) && !/^(https?:|\/|#)/.test(s) && !/[{}<>]/.test(s) && !/^[a-z0-9_.:\-]+$/.test(s) && !/^[A-Z0-9_]+$/.test(s) && !/^(p|mi)-[\w-]+( [\w-]+)*$/.test(s)
const norm = (s) => s.replace(/\s+/g, ' ').trim()

const found = new Map() // text -> screen
for (const file of FILES.sort()) {
  const rel = path.relative(root, file)
  const screen = (SCREENS.find(([re]) => re.test(rel)) ?? [null, 'Wspólne elementy'])[1]
  const src = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const add = (raw) => {
    const t = norm(raw)
    if (!t || t.length > 400 || !visible(t)) return
    if (!found.has(t)) found.set(t, screen)
  }
  /** Literał w wyrażeniu JSX ({a ? 'x' : 'y'}, {b && 'z'}), nie w warunku. */
  const inJsxExpr = (n) => {
    let c = n
    while (c.parent) {
      const p = c.parent
      if (ts.isJsxExpression(p)) return !ts.isJsxAttribute(p.parent) || ATTRS.has(p.parent.name.getText())
      if (ts.isParenthesizedExpression(p)) { c = p; continue }
      if (ts.isConditionalExpression(p) && p.condition !== c) { c = p; continue }
      if (ts.isBinaryExpression(p) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(p.operatorToken.kind) && (p.right === c || p.operatorToken.kind !== ts.SyntaxKind.AmpersandAmpersandToken)) { c = p; continue }
      return false
    }
    return false
  }
  const visit = (n) => {
    if (ts.isJsxText(n)) add(n.getText())
    else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      const p = n.parent
      if (ts.isJsxAttribute(p) && ATTRS.has(p.name.getText())) add(n.text)
      else if (ts.isPropertyAssignment(p) && p.initializer === n) {
        const key = p.name.getText().replace(/['"]/g, '')
        let obj = p.parent
        let decl = obj?.parent
        while (decl && (ts.isArrayLiteralExpression(decl) || ts.isObjectLiteralExpression(decl) || ts.isAsExpression(decl) || ts.isSatisfiesExpression?.(decl))) decl = decl.parent
        const declName = decl && ts.isVariableDeclaration(decl) ? decl.name.getText() : ''
        if (PROPS.has(key) || LABEL_OBJ.test(declName)) add(n.text)
      } else if (inJsxExpr(n)) add(n.text)
    }
    ts.forEachChild(n, visit)
  }
  visit(src)
}

const order = [...new Set(SCREENS.map(([, s]) => s)), 'Wspólne elementy']
const entries = [...found.entries()].sort((a, b) => order.indexOf(a[1]) - order.indexOf(b[1]))
const body = `/* Plik generowany: node scripts/gen-puls-texts.mjs (nie edytuj ręcznie). */
/** Wszystkie napisy ekranów Pulsu Firmy: [tekst, ekran]. Do edytora „Teksty Pulsu”. */
export const PULS_TEXTS: ReadonlyArray<readonly [string, string]> = ${JSON.stringify(entries, null, 2)}
`
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : ''
  if (cur !== body) {
    console.error('Katalog tekstów Pulsu jest nieaktualny: uruchom node scripts/gen-puls-texts.mjs')
    process.exit(1)
  }
  console.log(`OK, ${entries.length} tekstów`)
} else {
  fs.writeFileSync(OUT, body)
  console.log(`Zapisano ${entries.length} tekstów do ${path.relative(root, OUT)}`)
}
