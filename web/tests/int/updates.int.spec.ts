import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { clearUpdatesCache, deployUpdate, listUpdates, summarizeBody, type Fetcher } from '@/lib/updates'

const BRANCH = 'claude/project-thread-5zvea5'
const SHA = 'a'.repeat(40)

const pr = (over: Record<string, unknown> = {}) => ({
  number: 12,
  title: 'Przycisk aktualizacji',
  body: '<!-- x -->\n_Requested by **W** · [project thread](https://claude.ai/code/project/x)_\n\n## Po co\nPierwszy **akapit** z [linkiem](https://x).\n\n## Zmiany\n- punkt `a`\n- punkt b\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)\n',
  html_url: 'https://github.com/o/r/pull/12',
  state: 'open',
  draft: false,
  merged: false,
  created_at: '2026-12-16T10:00:00Z',
  mergeable: true,
  mergeable_state: 'clean',
  base: { ref: BRANCH, repo: { full_name: 'wmsielicki-admin/mobilny-interes' } },
  head: { sha: SHA },
  ...over,
})

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })

/** Atrapa GitHuba: zapisuje wywołania i odpowiada według ścieżki. */
const fakeGitHub = (routes: Record<string, () => Response>) => {
  const calls: { url: string; init?: RequestInit }[] = []
  const fetcher: Fetcher = async (url, init) => {
    calls.push({ url, init })
    const path = url.replace('https://api.github.com', '')
    const key = `${init?.method ?? 'GET'} ${path.split('?')[0]}${path.includes('state=closed') ? '?closed' : ''}`
    const route = routes[key]
    if (!route) return json({ message: 'Not Found' }, 404)
    return route()
  }
  return { fetcher, calls }
}

describe('summarizeBody', () => {
  it('pomija znaczniki techniczne i zwraca opis oraz punkty bez Markdownu', () => {
    const r = summarizeBody(pr().body)
    expect(r.summary).toBe('Pierwszy akapit z linkiem.')
    expect(r.details).toEqual(['punkt a', 'punkt b'])
  })

  it('radzi sobie z pustym opisem i samymi punktami', () => {
    expect(summarizeBody(null)).toEqual({ summary: '', details: [] })
    expect(summarizeBody('## Co\n- jeden\n- dwa')).toEqual({ summary: 'jeden', details: ['dwa'] })
  })

  it('skraca bardzo długi opis', () => {
    const r = summarizeBody(`## A\n${'słowo '.repeat(200)}`)
    expect(r.summary.length).toBeLessThanOrEqual(321)
    expect(r.summary.endsWith('…')).toBe(true)
  })
})

describe('aktualizacje z GitHuba', () => {
  beforeEach(() => {
    clearUpdatesCache()
    delete process.env.GITHUB_DEPLOY_TOKEN
  })
  afterEach(() => {
    delete process.env.GITHUB_DEPLOY_TOKEN
    vi.restoreAllMocks()
  })

  it('listuje czekające zmiany z gałęzi wdrożeniowej i ostatnio wdrożone', async () => {
    const { fetcher, calls } = fakeGitHub({
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls': () => json([pr({ mergeable: null, mergeable_state: undefined })]),
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls?closed': () =>
        json([pr({ number: 9, merged_at: '2026-12-15T10:00:00Z' }), pr({ number: 8, merged_at: null })]),
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls/12': () => json(pr()),
    })
    const o = await listUpdates(fetcher, { fresh: true })
    expect(calls[0].url).toContain(`base=${encodeURIComponent(BRANCH)}`)
    expect(o.canDeploy).toBe(false)
    expect(o.pending).toHaveLength(1)
    expect(o.pending[0]).toMatchObject({ number: 12, state: 'ready', sha: SHA, summary: 'Pierwszy akapit z linkiem.' })
    expect(o.recent.map((r) => r.number)).toEqual([9])
  })

  it('ponawia zapytanie, gdy GitHub jeszcze sprawdza zmianę, i nie zapamiętuje takiej listy', async () => {
    let n = 0
    const { fetcher } = fakeGitHub({
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls': () => json([pr()]),
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls?closed': () => json([]),
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls/12': () => json(n++ === 0 ? pr({ mergeable: null, mergeable_state: 'unknown' }) : pr()),
    })
    const o = await listUpdates(fetcher, { fresh: true, retryDelayMs: 1 })
    expect(o.pending[0].state).toBe('ready')

    clearUpdatesCache()
    const still = fakeGitHub({
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls': () => json([pr()]),
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls?closed': () => json([]),
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls/12': () => json(pr({ mergeable: null, mergeable_state: 'unknown' })),
    })
    expect((await listUpdates(still.fetcher, { fresh: true, retryDelayMs: 1 })).pending[0].state).toBe('checking')
    const before = still.calls.length
    await listUpdates(still.fetcher, { retryDelayMs: 1 })
    expect(still.calls.length).toBeGreaterThan(before)
  })

  it('oznacza konflikty i wersje robocze', async () => {
    const { fetcher } = fakeGitHub({
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls': () => json([pr({ number: 1 }), pr({ number: 2 })]),
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls?closed': () => json([]),
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls/1': () => json(pr({ number: 1, mergeable: false, mergeable_state: 'dirty' })),
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls/2': () => json(pr({ number: 2, draft: true })),
    })
    const o = await listUpdates(fetcher, { fresh: true })
    expect(o.pending.map((p) => p.state)).toEqual(['conflict', 'draft'])
  })

  it('bez klucza nie scala niczego', async () => {
    const { fetcher, calls } = fakeGitHub({})
    const r = await deployUpdate(12, SHA, fetcher)
    expect(r).toMatchObject({ ok: false, status: 503 })
    expect(calls).toHaveLength(0)
  })

  it('scala dokładnie tę wersję, którą widział administrator', async () => {
    process.env.GITHUB_DEPLOY_TOKEN = 'github_pat_test'
    const { fetcher, calls } = fakeGitHub({
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls/12': () => json(pr()),
      'PUT /repos/wmsielicki-admin/mobilny-interes/pulls/12/merge': () => json({ merged: true, sha: 'b'.repeat(40) }),
    })
    const r = await deployUpdate(12, SHA, fetcher)
    expect(r).toMatchObject({ ok: true, title: 'Przycisk aktualizacji' })
    const merge = calls.find((c) => c.init?.method === 'PUT')!
    expect(JSON.parse(String(merge.init!.body))).toMatchObject({ sha: SHA, merge_method: 'merge' })
    expect((merge.init!.headers as Record<string, string>).authorization).toBe('Bearer github_pat_test')
  })

  it.each([
    ['inna gałąź docelowa', pr({ base: { ref: 'main', repo: { full_name: 'wmsielicki-admin/mobilny-interes' } } }), 400],
    ['zmieniony kod od otwarcia pulpitu', pr({ head: { sha: 'c'.repeat(40) } }), 409],
    ['konflikt', pr({ mergeable: false, mergeable_state: 'dirty' }), 409],
    ['wersja robocza', pr({ draft: true }), 409],
    ['już wdrożona', pr({ merged: true, state: 'closed' }), 409],
    ['GitHub jeszcze sprawdza', pr({ mergeable: null }), 409],
  ])('odmawia, gdy %s', async (_name, data, status) => {
    process.env.GITHUB_DEPLOY_TOKEN = 'github_pat_test'
    const { fetcher, calls } = fakeGitHub({ 'GET /repos/wmsielicki-admin/mobilny-interes/pulls/12': () => json(data) })
    const r = await deployUpdate(12, SHA, fetcher)
    expect(r).toMatchObject({ ok: false, status })
    expect(calls.some((c) => c.init?.method === 'PUT')).toBe(false)
  })

  it('odrzuca nieprawidłowe dane wejściowe', async () => {
    process.env.GITHUB_DEPLOY_TOKEN = 'github_pat_test'
    const { fetcher, calls } = fakeGitHub({})
    expect(await deployUpdate(-1, SHA, fetcher)).toMatchObject({ ok: false, status: 400 })
    expect(await deployUpdate(12, 'nie-sha', fetcher)).toMatchObject({ ok: false, status: 400 })
    expect(calls).toHaveLength(0)
  })

  it('zgłasza nieważny klucz', async () => {
    process.env.GITHUB_DEPLOY_TOKEN = 'github_pat_test'
    const { fetcher } = fakeGitHub({
      'GET /repos/wmsielicki-admin/mobilny-interes/pulls/12': () => json(pr()),
      'PUT /repos/wmsielicki-admin/mobilny-interes/pulls/12/merge': () => json({ message: 'Bad credentials' }, 401),
    })
    const r = await deployUpdate(12, SHA, fetcher)
    expect(r).toMatchObject({ ok: false })
    if (!r.ok) expect(r.error).toContain('odnowić')
  })
})

describe('endpoint /api/updates/deploy', () => {
  let payload: import('payload').Payload
  let superId: number
  let adminId: number
  const as = async (id: number) => ({ ...(await payload.findByID({ collection: 'users', id, overrideAccess: true })), collection: 'users' as const })
  const call = async (user: unknown, body: unknown, contentType = 'application/json') => {
    const { updatesDeploy } = await import('@/endpoints/updates')
    const req = {
      user,
      payload,
      headers: new Headers({ 'content-type': contentType }),
      json: async () => body,
    }
    return updatesDeploy.handler(req as never)
  }

  beforeAll(async () => {
    const { getPayload } = await import('payload')
    const { default: config } = await import('@/payload.config')
    payload = await getPayload({ config })
    await payload.delete({ collection: 'users', where: { email: { like: 'deploy-' } }, overrideAccess: true })
    superId = (await payload.create({ collection: 'users', overrideAccess: true, context: { trusted: true }, data: { email: 'deploy-super@test.local', password: 'password123', roles: ['superadmin', 'admin'] } })).id
    adminId = (await payload.create({ collection: 'users', overrideAccess: true, context: { trusted: true }, data: { email: 'deploy-admin@test.local', password: 'password123', roles: ['admin'] } })).id
  })
  afterAll(async () => {
    await payload.delete({ collection: 'users', where: { email: { like: 'deploy-' } }, overrideAccess: true })
  })

  it('jest tylko dla superadministratora', async () => {
    expect((await call(null, {})).status).toBe(403)
    expect((await call(await as(adminId), { number: 1, sha: SHA, password: 'password123' })).status).toBe(403)
  })

  it('wymaga JSON i poprawnego hasła', async () => {
    const su = await as(superId)
    expect((await call(su, {}, 'application/x-www-form-urlencoded')).status).toBe(400)
    expect((await call(su, { number: 12, sha: SHA })).status).toBe(400)
    expect((await call(su, { number: 12, sha: SHA, password: 'zle-haslo' })).status).toBe(401)
  })

  it('z poprawnym hasłem, ale bez klucza GitHub, nie wdraża', async () => {
    const res = await call(await as(superId), { number: 12, sha: SHA, password: 'password123' })
    expect(res.status).toBe(503)
  })
})

describe('wersja strony (stopka menu)', () => {
  it('rozpoznaje numer i tytuł scalonej zmiany', async () => {
    const { prFromSubject, titleFromCommit, versionLabel } = await import('@/lib/buildInfo')
    expect(prFromSubject('Merge pull request #11 from wmsielicki-admin/x')).toBe('11')
    expect(titleFromCommit('Merge pull request #11 from wmsielicki-admin/x', '\nPanel: aktualizacje\n')).toBe('Panel: aktualizacje')
    expect(titleFromCommit('Merge pull request #12: Wersja w menu', '')).toBe('Wersja w menu')
    expect(titleFromCommit('Poprawka literówki', '')).toBe('Poprawka literówki')
    expect(versionLabel({ pr: '11', sha: 'abc' })).toBe('#11')
    expect(versionLabel({ pr: '', sha: '961142a0000' })).toBe('961142a')
    expect(versionLabel({ pr: '', sha: '' })).toBe('nieznana')
  })
})
