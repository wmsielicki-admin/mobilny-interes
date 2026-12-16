import type { Endpoint } from 'payload'

import { isSuperAdmin } from '../access/roles'
import { deployUpdate, listUpdates } from '../lib/updates'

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
    const password = String(body?.password ?? '')
    const email = String((req.user as { email?: string }).email ?? '')
    if (!password) return Response.json({ error: 'Podaj swoje hasło, żeby potwierdzić wdrożenie.' }, { status: 400 })

    const { payload } = req
    try {
      await payload.login({ collection: 'users', data: { email, password }, overrideAccess: true })
    } catch {
      payload.logger.warn(`DEPLOY: ${email} podał błędne hasło przy wdrażaniu #${number}`)
      return Response.json({ error: 'Hasło jest nieprawidłowe (po 5 błędnych próbach konto blokuje się na 15 minut).' }, { status: 401 })
    }

    const result = await deployUpdate(number, sha)
    if (!result.ok) {
      payload.logger.warn(`DEPLOY: ${email} nie wdrożył #${number}: ${result.error}`)
      return Response.json({ error: result.error }, { status: result.status })
    }
    payload.logger.info(`DEPLOY: ${email} wdrożył #${number} „${result.title}” (${sha.slice(0, 7)} -> ${result.sha.slice(0, 7)})`)
    return Response.json({ ok: true, number, title: result.title })
  },
}
