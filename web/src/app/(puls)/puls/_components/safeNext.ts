/** Powrót tylko na strony Pulsu (bez przekierowań na inne adresy). */
export function safeNext(v: unknown): string {
  const s = typeof v === 'string' ? v : ''
  return /^\/puls(\/[\w\-/]*)?$/.test(s) ? s : '/puls'
}
