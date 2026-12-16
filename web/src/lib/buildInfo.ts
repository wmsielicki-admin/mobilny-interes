import { execSync } from 'node:child_process'

/**
 * Wersja strony ustalana podczas budowania (next.config.ts), pokazywana na dole menu panelu.
 * Kolejność źródeł: zmienne MI_BUILD_* (gdyby hosting je podał), lokalne repozytorium git,
 * a na końcu GitHub API (ostatni commit gałęzi wdrożeniowej; Hostinger buduje bez katalogu .git).
 */
export type BuildInfo = { time: string; sha: string; pr: string; title: string }

const git = (cmd: string) => execSync(`git ${cmd}`, { stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }).toString().trim()

/** „Merge pull request #11 from …” → 11; zwykły commit → ''. */
export const prFromSubject = (subject: string) => subject.match(/Merge pull request #(\d+)/)?.[1] ?? ''

/** Tytuł zmiany: po „#N: ” (scalenie z panelu) albo pierwsza linia opisu commita (scalenie na GitHubie). */
export const titleFromCommit = (subject: string, body: string) => {
  if (!prFromSubject(subject)) return subject
  const inline = subject.match(/Merge pull request #\d+: (.+)$/)?.[1]
  return (inline ?? body.split('\n').find((l) => l.trim()) ?? '').trim()
}

export async function readBuildInfo(): Promise<BuildInfo> {
  const time = new Date().toISOString()
  if (process.env.MI_BUILD_SHA) {
    return { time, sha: process.env.MI_BUILD_SHA, pr: process.env.MI_BUILD_PR ?? '', title: process.env.MI_BUILD_TITLE ?? '' }
  }
  try {
    const [sha, subject, body] = [git('rev-parse HEAD'), git('log -1 --format=%s'), git('log -1 --format=%b')]
    return { time, sha, pr: prFromSubject(subject), title: titleFromCommit(subject, body) }
  } catch {
    // brak gita na serwerze budującym
  }
  try {
    const repo = process.env.DEPLOY_REPO?.trim() || 'wmsielicki-admin/mobilny-interes'
    const branch = process.env.DEPLOY_BRANCH?.trim() || 'claude/project-thread-5zvea5'
    const token = process.env.GITHUB_DEPLOY_TOKEN?.trim()
    const res = await fetch(`https://api.github.com/repos/${repo}/commits/${encodeURIComponent(branch)}`, {
      headers: {
        accept: 'application/vnd.github+json',
        'user-agent': 'mobilny-interes-build',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      signal: AbortSignal.timeout(8000),
    })
    if (res.ok) {
      const c = (await res.json()) as { sha: string; commit: { message: string } }
      const [subject, ...rest] = c.commit.message.split('\n')
      return { time, sha: c.sha, pr: prFromSubject(subject), title: titleFromCommit(subject, rest.join('\n')) }
    }
  } catch {
    // GitHub niedostępny: zostaje sam czas budowania
  }
  return { time, sha: '', pr: '', title: '' }
}

/** Odczyt w aplikacji (wartości wstawione przez next.config.ts → env). */
export const buildInfo = (): BuildInfo => ({
  time: process.env.MI_BUILD_TIME ?? '',
  sha: process.env.MI_BUILD_SHA ?? '',
  pr: process.env.MI_BUILD_PR ?? '',
  title: process.env.MI_BUILD_TITLE ?? '',
})

/** Etykieta wersji: numer ostatniej scalonej zmiany (PR), a bez niego skrót commita. */
export const versionLabel = (b: Pick<BuildInfo, 'sha' | 'pr'>) => (b.pr ? `#${b.pr}` : b.sha ? b.sha.slice(0, 7) : 'nieznana')

const startedAt = new Date().toISOString()
let runtimeInfo: Promise<BuildInfo> | null = null

/**
 * Wersja do wyświetlenia: wartości z budowania, a gdy hosting ich nie przekazał (np. podmienił
 * next.config), jednorazowo z GitHuba (ostatni commit gałęzi wdrożeniowej) i czas startu serwera.
 */
export async function currentBuildInfo(): Promise<BuildInfo> {
  const b = buildInfo()
  if (b.sha && b.time) return b
  runtimeInfo ??= readBuildInfo().then((r) => ({ ...r, time: b.time || startedAt }))
  return runtimeInfo
}
