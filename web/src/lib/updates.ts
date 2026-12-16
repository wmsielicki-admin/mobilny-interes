/**
 * Aktualizacje strony z panelu admina („Aktualizacje” na pulpicie, tylko superadministrator).
 *
 * Każda aktualizacja to pull request na GitHubie do gałęzi, z której Hostinger automatycznie
 * wdraża stronę (DEPLOY_BRANCH). Lista czekających zmian jest publiczna (repozytorium jest
 * publiczne), a scalenie wymaga klucza GITHUB_DEPLOY_TOKEN: fine-grained token tylko do tego
 * repozytorium, z uprawnieniami Contents i Pull requests (Read and write).
 *
 * Zabezpieczenia scalania: tylko PR do DEPLOY_BRANCH, otwarty, nie szkic, bez konfliktów,
 * i dokładnie ta wersja kodu (sha), którą superadministrator widział na liście.
 */

export const DEPLOY_REPO = () => process.env.DEPLOY_REPO?.trim() || 'wmsielicki-admin/mobilny-interes'
export const DEPLOY_BRANCH = () => process.env.DEPLOY_BRANCH?.trim() || 'claude/project-thread-5zvea5'
export const deployToken = () => process.env.GITHUB_DEPLOY_TOKEN?.trim() || ''

export type PendingUpdate = {
  number: number
  title: string
  summary: string
  details: string[]
  url: string
  sha: string
  createdAt: string
  draft: boolean
  /** ready = można wdrożyć; checking = GitHub jeszcze liczy; conflict = konflikt; blocked = inny powód */
  state: 'ready' | 'checking' | 'conflict' | 'blocked' | 'draft'
}

export type DeployedUpdate = { number: number; title: string; url: string; mergedAt: string }

type GhPull = {
  number: number
  title: string
  body: string | null
  html_url: string
  state: string
  draft?: boolean
  merged?: boolean
  merged_at?: string | null
  created_at: string
  mergeable?: boolean | null
  mergeable_state?: string
  base: { ref: string; repo?: { full_name: string } }
  head: { sha: string }
}

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>

const API = 'https://api.github.com'

const gh = async <T>(fetcher: Fetcher, path: string, init: RequestInit = {}, token = deployToken()): Promise<{ ok: boolean; status: number; data: T }> => {
  const headers: Record<string, string> = {
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    'user-agent': 'mobilny-interes-admin',
    ...((init.headers as Record<string, string>) ?? {}),
  }
  if (token) headers.authorization = `Bearer ${token}`
  const res = await fetcher(`${API}${path}`, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(15000) })
  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    data = null
  }
  return { ok: res.ok, status: res.status, data: data as T }
}

/** Usuwa z opisu PR znaczniki techniczne (atrybucja, linki do sesji) i formatowanie Markdown. */
const plain = (line: string) =>
  line
    .replace(/!\[[^\]]*]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '')
    .replace(/^\s*>\s?/, '')
    .replace(/\s+/g, ' ')
    .trim()

const NOISE = [/^_?requested by/i, /generated with/i, /claude\.ai\/code/i, /^-{3,}$/, /^\|/]

/**
 * Krótki opis zmiany po polsku z treści PR: pierwszy akapit pierwszej sekcji („Po co”,
 * „Co się zmienia”…) jako podsumowanie i do 8 punktów jako szczegóły.
 */
export function summarizeBody(body: string | null | undefined): { summary: string; details: string[] } {
  const text = String(body ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/```[\s\S]*?```/g, '')
  const lines = text.split(/\r?\n/)
  const paragraphs: string[] = []
  const bullets: string[] = []
  let current = ''
  let sections = 0
  const flush = () => {
    if (current.trim()) paragraphs.push(current.trim())
    current = ''
  }
  for (const raw of lines) {
    if (NOISE.some((r) => r.test(raw.trim()))) continue
    if (/^\s*#{1,6}\s/.test(raw)) {
      flush()
      sections++
      if (sections > 3) break
      continue
    }
    if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(raw)) {
      flush()
      const b = plain(raw)
      if (b && bullets.length < 8) bullets.push(b.length > 220 ? `${b.slice(0, 217).trimEnd()}…` : b)
      continue
    }
    if (!raw.trim()) {
      flush()
      continue
    }
    current += ` ${plain(raw)}`
  }
  flush()
  let summary = paragraphs[0] ?? bullets[0] ?? ''
  if (summary.length > 320) summary = `${summary.slice(0, 317).replace(/\s+\S*$/, '')}…`
  const details = paragraphs[0] ? bullets : bullets.slice(1)
  return { summary, details }
}

const stateOf = (pr: GhPull): PendingUpdate['state'] => {
  if (pr.draft) return 'draft'
  if (pr.mergeable === null || pr.mergeable === undefined || pr.mergeable_state === 'unknown') return 'checking'
  if (pr.mergeable === false || pr.mergeable_state === 'dirty') return 'conflict'
  if (['clean', 'unstable', 'has_hooks'].includes(pr.mergeable_state ?? '')) return 'ready'
  return 'blocked'
}

const toUpdate = (pr: GhPull): PendingUpdate => {
  const { summary, details } = summarizeBody(pr.body)
  return {
    number: pr.number,
    title: pr.title,
    summary,
    details,
    url: pr.html_url,
    sha: pr.head.sha,
    createdAt: pr.created_at,
    draft: Boolean(pr.draft),
    state: stateOf(pr),
  }
}

export type UpdatesOverview = {
  branch: string
  repo: string
  canDeploy: boolean
  pending: PendingUpdate[]
  recent: DeployedUpdate[]
  error?: string
}

let cache: { at: number; value: UpdatesOverview } | null = null
const CACHE_MS = 60_000

export const clearUpdatesCache = () => {
  cache = null
}

/** Czekające aktualizacje (otwarte PR do gałęzi wdrożeniowej) i 5 ostatnio wdrożonych. */
export async function listUpdates(fetcher: Fetcher = fetch, opts: { fresh?: boolean; retryDelayMs?: number } = {}): Promise<UpdatesOverview> {
  if (!opts.fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.value
  const repo = DEPLOY_REPO()
  const branch = DEPLOY_BRANCH()
  const base = encodeURIComponent(branch)
  const [open, closed] = await Promise.all([
    gh<GhPull[]>(fetcher, `/repos/${repo}/pulls?state=open&base=${base}&sort=created&direction=asc&per_page=30`),
    gh<GhPull[]>(fetcher, `/repos/${repo}/pulls?state=closed&base=${base}&sort=updated&direction=desc&per_page=20`),
  ])
  const overview: UpdatesOverview = { branch, repo, canDeploy: Boolean(deployToken()), pending: [], recent: [] }
  if (!open.ok || !Array.isArray(open.data)) {
    overview.error =
      open.status === 403 || open.status === 429
        ? 'GitHub chwilowo ogranicza liczbę zapytań. Spróbuj za kilka minut.'
        : 'Nie udało się pobrać listy aktualizacji z GitHuba.'
    return overview
  }
  // Lista PR nie zawiera informacji o konfliktach, więc dociągamy szczegóły każdego (zwykle 1–3).
  const details = await Promise.all(
    open.data.slice(0, 10).map(async (pr) => {
      const one = await gh<GhPull>(fetcher, `/repos/${repo}/pulls/${pr.number}`)
      return one.ok && one.data ? one.data : pr
    }),
  )
  // GitHub liczy możliwość scalenia dopiero po pierwszym zapytaniu o PR, więc „nieznane” sprawdzamy jeszcze raz
  if (details.some((pr) => stateOf(pr) === 'checking')) {
    await new Promise((r) => setTimeout(r, opts.retryDelayMs ?? 1500))
    for (const [i, pr] of details.entries()) {
      if (stateOf(pr) !== 'checking') continue
      const again = await gh<GhPull>(fetcher, `/repos/${repo}/pulls/${pr.number}`)
      if (again.ok && again.data) details[i] = again.data
    }
  }
  overview.pending = details.map(toUpdate)
  if (closed.ok && Array.isArray(closed.data)) {
    overview.recent = closed.data
      .filter((pr) => pr.merged_at)
      .sort((a, b) => String(b.merged_at).localeCompare(String(a.merged_at)))
      .slice(0, 5)
      .map((pr) => ({ number: pr.number, title: pr.title, url: pr.html_url, mergedAt: String(pr.merged_at) }))
  }
  // Nie zapamiętujemy listy, na której GitHub wciąż coś sprawdza
  if (!overview.pending.some((p) => p.state === 'checking')) cache = { at: Date.now(), value: overview }
  return overview
}

export type DeployResult =
  | { ok: true; sha: string; title: string }
  | { ok: false; status: number; error: string; code?: 'checking' | 'fatal' }

/** Scala wskazany PR, jeśli nadal spełnia wszystkie warunki i ma dokładnie oczekiwaną wersję kodu. */
export async function deployUpdate(number: number, expectedSha: string, fetcher: Fetcher = fetch): Promise<DeployResult> {
  const token = deployToken()
  if (!token)
    return { ok: false, status: 503, code: 'fatal', error: 'Brak klucza GitHub (GITHUB_DEPLOY_TOKEN) w ustawieniach serwera. Wdrożenie z panelu jest wyłączone.' }
  if (!Number.isInteger(number) || number <= 0 || !/^[0-9a-f]{40}$/i.test(expectedSha))
    return { ok: false, status: 400, error: 'Nieprawidłowa aktualizacja.' }
  const repo = DEPLOY_REPO()
  const branch = DEPLOY_BRANCH()
  const pr = await gh<GhPull>(fetcher, `/repos/${repo}/pulls/${number}`, {}, token)
  if (!pr.ok || !pr.data) return { ok: false, status: 502, error: 'Nie udało się odczytać tej aktualizacji z GitHuba.' }
  const p = pr.data
  if (p.base.ref !== branch || (p.base.repo && p.base.repo.full_name.toLowerCase() !== repo.toLowerCase()))
    return { ok: false, status: 400, error: 'Ta zmiana nie dotyczy strony, więc nie można jej wdrożyć z panelu.' }
  if (p.merged) return { ok: false, status: 409, error: 'Ta aktualizacja jest już wdrożona.' }
  if (p.state !== 'open') return { ok: false, status: 409, error: 'Ta aktualizacja została zamknięta.' }
  if (p.head.sha.toLowerCase() !== expectedSha.toLowerCase())
    return { ok: false, status: 409, error: 'Aktualizacja zmieniła się od otwarcia pulpitu. Odśwież listę i sprawdź opis jeszcze raz.' }
  const state = stateOf(p)
  if (state === 'draft') return { ok: false, status: 409, error: 'To jeszcze wersja robocza, nie jest gotowa do wdrożenia.' }
  if (state === 'checking') return { ok: false, status: 409, code: 'checking', error: 'GitHub jeszcze sprawdza tę zmianę. Spróbuj za minutę.' }
  if (state === 'conflict') return { ok: false, status: 409, error: 'Ta zmiana koliduje z inną. Poproś Claude o poprawkę.' }
  if (state !== 'ready') return { ok: false, status: 409, error: 'GitHub nie pozwala teraz scalić tej zmiany.' }

  const merge = await gh<{ merged?: boolean; sha?: string; message?: string }>(
    fetcher,
    `/repos/${repo}/pulls/${number}/merge`,
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sha: p.head.sha, merge_method: 'merge', commit_title: `Merge pull request #${number}: ${p.title}`.slice(0, 250) }),
    },
    token,
  )
  clearUpdatesCache()
  if (merge.ok && merge.data?.merged) return { ok: true, sha: String(merge.data.sha ?? ''), title: p.title }
  if (merge.status === 401 || merge.status === 403)
    return { ok: false, status: 502, code: 'fatal', error: 'Klucz GitHub jest nieważny albo nie ma uprawnień do scalania. Trzeba go odnowić.' }
  if (merge.status === 409) return { ok: false, status: 409, error: 'Aktualizacja zmieniła się w międzyczasie. Odśwież listę.' }
  return { ok: false, status: 502, error: 'GitHub odrzucił scalenie. Spróbuj ponownie za chwilę.' }
}

export type DeployAllItem = { number: number; sha: string }
export type DeployAllResult = { number: number; ok: boolean; title?: string; sha?: string; error?: string }

/**
 * „Wdróż wszystkie”: scala zmiany po kolei, w podanej kolejności. Po każdym scaleniu GitHub
 * od nowa sprawdza pozostałe zmiany, więc stan „sprawdza” ponawiamy kilka razy. Błąd jednej
 * zmiany (np. konflikt) nie zatrzymuje pozostałych; brak lub nieważny klucz zatrzymuje wszystko.
 */
export async function deployAll(
  items: DeployAllItem[],
  fetcher: Fetcher = fetch,
  opts: { waitMs?: number; tries?: number } = {},
): Promise<DeployAllResult[]> {
  const waitMs = opts.waitMs ?? 2000
  const tries = opts.tries ?? 6
  const results: DeployAllResult[] = []
  for (const [i, item] of items.entries()) {
    let r = await deployUpdate(item.number, item.sha, fetcher)
    for (let t = 1; !r.ok && r.code === 'checking' && t < tries; t++) {
      await new Promise((res) => setTimeout(res, waitMs))
      r = await deployUpdate(item.number, item.sha, fetcher)
    }
    results.push(r.ok ? { number: item.number, ok: true, title: r.title, sha: r.sha } : { number: item.number, ok: false, error: r.error })
    if (!r.ok && r.code === 'fatal') {
      for (const rest of items.slice(i + 1)) results.push({ number: rest.number, ok: false, error: 'Pominięto: ' + r.error })
      break
    }
  }
  return results
}
