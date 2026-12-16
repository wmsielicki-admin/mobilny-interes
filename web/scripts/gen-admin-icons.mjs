// Generuje src/app/(payload)/admin-icons.scss: ikony Lucide (maski CSS) dla menu i kart pulpitu panelu.
// Uruchom: node scripts/gen-admin-icons.mjs
import fs from 'fs'
import path from 'path'

const MAP = {
  listings: 'store', inquiries: 'message-square-text', users: 'users', posts: 'newspaper', media: 'image',
  contacts: 'contact-round', invoices: 'file-text', expenses: 'receipt', documents: 'folder-open',
  channels: 'radio-tower', campaigns: 'megaphone', 'content-plan': 'calendar-days',
  'site-settings': 'settings', 'company-details': 'building-2', 'buyer-leads': 'calculator', reports: 'flag',
  conversations: 'messages-square', messages: 'message-circle', pricing: 'badge-percent',
  'login-events': 'log-in',
}
// Ikona zapasowa dla nowych pozycji bez wpisu w MAP (zamiast pustego kwadratu)
const FALLBACK = 'circle-dot'
const dir = 'node_modules/lucide-react/dist/esm/icons'
const svgOf = async (name) => {
  let mod = await import(path.resolve(dir, `${name}.mjs`))
  if (!mod.__iconData) {
    // Alias: plik przekierowuje do innej ikony
    const target = fs.readFileSync(path.resolve(dir, `${name}.mjs`), 'utf8').match(/from '\.\/(.+?)\.mjs'/)?.[1]
    mod = await import(path.resolve(dir, `${target}.mjs`))
  }
  const body = mod.__iconData.node.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
}
let out = '// Wygenerowane przez scripts/gen-admin-icons.mjs, nie edytować ręcznie.\n'
{
  const url = `url("data:image/svg+xml,${encodeURIComponent(await svgOf(FALLBACK))}")`
  out += `.nav__link[id^="nav-"]::before, .card .card__title::before { mask-image: ${url}; -webkit-mask-image: ${url}; }\n`
}
for (const [slug, icon] of Object.entries(MAP)) {
  const url = `url("data:image/svg+xml,${encodeURIComponent(await svgOf(icon))}")`
  out += `#nav-${slug}::before, #nav-global-${slug}::before, #card-${slug} .card__title::before { mask-image: ${url}; -webkit-mask-image: ${url}; }\n`
}
fs.writeFileSync('src/app/(payload)/admin-icons.scss', out)
console.log('written', Object.keys(MAP).length)
