import type { Endpoint, PayloadRequest } from 'payload'

import { currentBuildInfo } from '../lib/buildInfo'
import { isSuperAdmin } from '../access/roles'
import { deployAll, deployUpdate, listUpdates } from '../lib/updates'
import { clientMeta, isLockedError, recordFailedLogin } from '../lib/loginLog'

/** Ponowne podanie hasła przed wdrożeniem (blokada konta po 5 błędnych próbach). */
const checkPassword = async (req: PayloadRequest, password: string, what: string): Promise<Response | null> => {
  const email = String((req.user as { email?: string }).email ?? '')
  if (!password) return Response.json({ error: 'Podaj swoje hasło, żeby potwierdzić wdrożenie.' }, { status: 400 })
  const meta = clientMeta(req.headers)
  try {
    await req.payload.login({ collection: 'users', data: { email, password }, overrideAccess: true, context: { loginSource: 'confirm', loginMeta: meta } })
    return null
  } catch (e) {
    await recordFailedLogin(req.payload, { email, locked: isLockedError(e), source: 'confirm', meta })
    req.payload.logger.warn(`DEPLOY: ${email} podał błędne hasło przy wdrażaniu ${what}`)
    return Response.json({ error: 'Hasło jest nieprawidłowe (po 5 błędnych próbach konto blokuje się na 15 minut).' }, { status: 401 })
  }
}

const forbidden = () => Response.json({ error: 'Aktualizacje może wdrażać tylko superadministrator.' }, { status: 403 })

/** GET /api/updates: czekające i ostatnio wdrożone aktualizacje (tylko superadministrator). */
export const updatesList: Endpoint = {
  path: '/updates',
  method: 'get',
  handler: async (req) => {
    if (!isSuperAdmin(req.user)) return forbidden()
    const fresh = new URL(req.url ?? 'http://x').searchParams.get('fresh') === '1'
    try {
      return Response.json(await listUpdates(fetch, { fresh }))
    } catch (err) {
      req.payload.logger.error({ err }, 'UPDATES: nie udało się pobrać listy')
      return Response.json({ error: 'Nie udało się połączyć z GitHubem.' }, { status: 502 })
    }
  },
}

/**
 * POST /api/updates/deploy { number, sha, password }: scala aktualizację, a Hostinger wdraża ją sam.
 * Wymaga roli superadministratora i ponownego podania hasła (blokada po 5 błędnych próbach).
 */
export const updatesDeploy: Endpoint = {
  path: '/updates/deploy',
  method: 'post',
  handler: async (req) => {
    if (!isSuperAdmin(req.user)) return forbidden()
    if (!String(req.headers.get('content-type') ?? '').includes('application/json'))
      return Response.json({ error: 'Nieprawidłowe zapytanie.' }, { status: 400 })
    const body = (await req.json?.().catch(() => null)) as { number?: unknown; sha?: unknown; password?: unknown } | null
    const number = Number(body?.number)
    const sha = String(body?.sha ?? '')
    const email = String((req.user as { email?: string }).email ?? '')
    const denied = await checkPassword(req, String(body?.password ?? ''), `#${number}`)
    if (denied) return denied
    const { payload } = req

    const result = await deployUpdate(number, sha)
    if (!result.ok) {
      payload.logger.warn(`DEPLOY: ${email} nie wdrożył #${number}: ${result.error}`)
      return Response.json({ error: result.error }, { status: result.status })
    }
    payload.logger.info(`DEPLOY: ${email} wdrożył #${number} „${result.title}” (${sha.slice(0, 7)} -> ${result.sha.slice(0, 7)})`)
    return Response.json({ ok: true, number, title: result.title, sha: result.sha })
  },
}

/**
 * POST /api/updates/deploy-all { items: [{ number, sha }], password }: „Wdróż wszystkie”.
 * Te same zabezpieczenia co pojedyncze wdrożenie; zmiany scalane po kolei.
 */
export const updatesDeployAll: Endpoint = {
  path: '/updates/deploy-all',
  method: 'post',
  handler: async (req) => {
    if (!isSuperAdmin(req.user)) return forbidden()
    if (!String(req.headers.get('content-type') ?? '').includes('application/json'))
      return Response.json({ error: 'Nieprawidłowe zapytanie.' }, { status: 400 })
    const body = (await req.json?.().catch(() => null)) as { items?: unknown; password?: unknown } | null
    const raw = Array.isArray(body?.items) ? (body.items as { number?: unknown; sha?: unknown }[]) : []
    const items = raw.slice(0, 10).map((i) => ({ number: Number(i?.number), sha: String(i?.sha ?? '') }))
    if (!items.length) return Response.json({ error: 'Brak aktualizacji do wdrożenia.' }, { status: 400 })
    const denied = await checkPassword(req, String(body?.password ?? ''), `wszystkich (${items.map((i) => '#' + i.number).join(', ')})`)
    if (denied) return denied
    const email = String((req.user as { email?: string }).email ?? '')
    const results = await deployAll(items)
    for (const r of results)
      if (r.ok) req.payload.logger.info(`DEPLOY: ${email} wdrożył #${r.number} „${r.title}” (wszystkie naraz)`)
      else req.payload.logger.warn(`DEPLOY: ${email} nie wdrożył #${r.number}: ${r.error}`)
    return Response.json({ results })
  },
}

/**
 * GET /api/updates/version: wersja, która teraz działa na serwerze (commit z ostatniego budowania).
 * Panel odpytuje ją po „Wdróż”, żeby pokazać na żywo: scalono → Hostinger buduje → nowa wersja online.
 */
export const updatesVersion: Endpoint = {
  path: '/updates/version',
  method: 'get',
  handler: async (req) => {
    if (!isSuperAdmin(req.user)) return forbidden()
    const b = await currentBuildInfo()
    return Response.json({ sha: b.sha, pr: b.pr, time: b.time }, { headers: { 'cache-control': 'no-store' } })
  },
}
