/** Wywołania /api/users/2fa/* z panelu (ciasteczko sesji, JSON). */
export async function call2fa<T = Record<string, unknown>>(path: string, body?: Record<string, unknown>): Promise<T & { error?: string }> {
  try {
    const res = await fetch(`/api/users/2fa/${path}`, {
      method: body ? 'POST' : 'GET',
      credentials: 'include',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
    const json = (await res.json().catch(() => ({}))) as T & { error?: string }
    if (!res.ok && !json.error) return { ...json, error: 'Coś poszło nie tak. Spróbuj ponownie.' }
    return json
  } catch {
    return { error: 'Brak połączenia z serwerem. Spróbuj ponownie.' } as T & { error?: string }
  }
}
