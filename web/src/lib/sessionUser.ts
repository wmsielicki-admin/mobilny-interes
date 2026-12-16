import { headers } from 'next/headers'
import type { Payload, TypedUser } from 'payload'

type MaybeProps = { initPageResult?: { req?: { user?: TypedUser | null } } }

/**
 * Pełny użytkownik z sesji do sprawdzania ról w komponentach serwerowych panelu.
 * Payload podaje komponentom (pulpit, stopka menu) `user` po filtrze uprawnień odczytu:
 * bez `_sid` i ukrytego pola `twoFactorSessions`. Przy włączonym 2FA taki użytkownik
 * wygląda na niepotwierdzonego i traci wszystkie role (pusty pulpit, brak stopki menu).
 */
export async function sessionUser(payload: Payload, props?: MaybeProps, fallback?: TypedUser | null): Promise<TypedUser | null> {
  const fromReq = props?.initPageResult?.req?.user
  if (fromReq) return fromReq
  try {
    const { user } = await payload.auth({ headers: await headers() })
    return (user as TypedUser | null) ?? null
  } catch {
    return fallback ?? null
  }
}
