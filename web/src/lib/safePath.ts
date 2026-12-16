/**
 * Adres powrotu po logowaniu / zapisaniu oferty. Przyjmujemy tylko ścieżki w obrębie naszej strony,
 * żeby nikt nie mógł podać linku, który po zalogowaniu przekieruje na obcą stronę (open redirect).
 * Odrzucamy m.in. „//obca.pl”, „/\obca.pl” (przeglądarki traktują „\” jak „/”) i znaki sterujące.
 */
export function safeLocalPath(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || value.length > 2000) return fallback
  if (!value.startsWith('/') || value.startsWith('//')) return fallback
  if (value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return fallback
  return value
}
