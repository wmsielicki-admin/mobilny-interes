import type { Access, FieldAccess, PayloadRequest } from 'payload'

/**
 * Role w systemie.
 * - staff (dostęp do panelu /admin): superadmin, admin, moderator, editor, finance, marketing
 * - superadmin: wszystko, w tym nadawanie roli superadmin; admin: wszystko poza tym
 * - konta publiczne: broker, seller, buyer
 */
export const ROLES = [
  { label: { pl: 'Superadministrator', en: 'Super admin' }, value: 'superadmin' },
  { label: { pl: 'Administrator', en: 'Administrator' }, value: 'admin' },
  { label: { pl: 'Moderator ogłoszeń', en: 'Moderator' }, value: 'moderator' },
  { label: { pl: 'Redaktor treści', en: 'Editor' }, value: 'editor' },
  { label: { pl: 'Finanse / księgowość', en: 'Finance' }, value: 'finance' },
  { label: { pl: 'Marketing', en: 'Marketing' }, value: 'marketing' },
  { label: { pl: 'Broker / partner', en: 'Broker / partner' }, value: 'broker' },
  { label: { pl: 'Sprzedający', en: 'Seller' }, value: 'seller' },
  { label: { pl: 'Kupujący', en: 'Buyer' }, value: 'buyer' },
] as const

export type Role = (typeof ROLES)[number]['value']

export const STAFF_ROLES: Role[] = ['superadmin', 'admin', 'moderator', 'editor', 'finance', 'marketing']

/** Pełny zestaw ról właściciela platformy. */
export const OWNER_ROLES: Role[] = ['superadmin', 'admin', 'moderator', 'editor']
export const PUBLIC_ROLES: Role[] = ['broker', 'seller', 'buyer']

type MaybeUser = PayloadRequest['user'] | null | undefined

/** Sesja potwierdzona kodem z aplikacji: identyfikator sesji (sid) i do kiedy ważna. */
export type TwoFactorSession = { sid: string; exp: number }

/**
 * Konto ma włączoną weryfikację dwuetapową, ale ta sesja (logowanie) nie została jeszcze
 * potwierdzona kodem. Do tego czasu konto nie ma żadnych uprawnień zespołu, także w API.
 */
export const twoFactorPending = (user: MaybeUser): boolean => {
  const u = user as { twoFactorEnabled?: boolean | null; twoFactorSessions?: TwoFactorSession[] | null; _sid?: string } | null | undefined
  if (!u?.twoFactorEnabled) return false
  if (!u._sid) return true
  const now = Date.now()
  return !(u.twoFactorSessions ?? []).some((s) => s?.sid === u._sid && s.exp > now)
}

/**
 * Konto, które MUSI mieć weryfikację dwuetapową (np. drugi właściciel), a jeszcze jej nie włączyło.
 * Takie konto nie ma żadnych uprawnień zespołu, dopóki nie włączy kodu z aplikacji.
 */
export const twoFactorSetupRequired = (user: MaybeUser): boolean => {
  const u = user as { twoFactorRequired?: boolean | null; twoFactorEnabled?: boolean | null } | null | undefined
  return Boolean(u?.twoFactorRequired && !u.twoFactorEnabled)
}

/** Role z konta bez sprawdzania drugiego kroku (tylko do decyzji „pokaż ekran kodu”). */
export const rolesOf = (user: MaybeUser): Role[] =>
  user && user.collection === 'users' ? (((user as { roles?: Role[] }).roles ?? []) as Role[]) : []

export const hasRole = (user: MaybeUser, ...roles: Role[]): boolean => {
  if (!user || user.collection !== 'users') return false
  if (twoFactorPending(user) || twoFactorSetupRequired(user)) return false
  const userRoles = ((user as { roles?: Role[] }).roles ?? []) as Role[]
  if (userRoles.includes('superadmin') || userRoles.includes('admin')) return true
  return userRoles.some((r) => roles.includes(r))
}

export const isSuperAdmin = (user: MaybeUser): boolean =>
  Boolean(user && user.collection === 'users' && !twoFactorPending(user) && !twoFactorSetupRequired(user) && ((user as { roles?: Role[] }).roles ?? []).includes('superadmin'))

export const isStaffUser = (user: MaybeUser) => hasRole(user, ...STAFF_ROLES)

/** Collection-level access helpers */
export const anyone: Access = () => true
export const isAdmin: Access = ({ req }) => hasRole(req.user, 'admin')
export const isStaff: Access = ({ req }) => isStaffUser(req.user)
export const isLoggedIn: Access = ({ req }) => Boolean(req.user)
export const roles =
  (...r: Role[]): Access =>
  ({ req }) =>
    hasRole(req.user, ...r)

/** Field-level helpers */
export const adminFieldOnly: FieldAccess = ({ req }) => hasRole(req.user, 'admin')
export const staffFieldOnly: FieldAccess = ({ req }) => isStaffUser(req.user)

/** Pole widoczne tylko dla zespołu i właściciela rekordu (pole owner). */
export const ownerOrStaffField: FieldAccess = ({ req, doc }) => {
  if (isStaffUser(req.user)) return true
  if (!req.user || !doc) return false
  const owner = (doc as { owner?: number | { id: number } | null }).owner
  const ownerId = typeof owner === 'object' && owner ? owner.id : owner
  return ownerId === req.user.id
}

/**
 * Zakres pracy każdej roli zespołu, pokazywany na pulpicie. Przy zmianie dostępu w kolekcjach
 * popraw też ten opis. `review` = uprawnienie przyznane warunkowo, do ponownej oceny.
 */
export const ROLE_SCOPES: { role: Role; label: string; scope: string; review?: string }[] = [
  { role: 'superadmin', label: 'Superadministrator', scope: 'Wszystko, w tym nadawanie roli superadministratora.' },
  { role: 'admin', label: 'Administrator', scope: 'Cały panel: ogłoszenia, konta, finanse, ustawienia i dane firmy.' },
  { role: 'moderator', label: 'Moderator ogłoszeń', scope: 'Ogłoszenia, zapytania, rozmowy w komunikatorze (w tym zatrzymane wiadomości, odblokowanie kontaktu i etap transakcji), zgłoszenia, konta użytkowników, kontakty CRM i leady.' },
  { role: 'editor', label: 'Redaktor treści', scope: 'Ogłoszenia, blog, media i ustawienia strony.' },
  {
    role: 'finance',
    label: 'Finanse / księgowość',
    scope: 'Faktury, koszty, dokumenty, kampanie, cennik, warunki prowizji w ogłoszeniach i transakcje w rozmowach (bez treści wiadomości) oraz podgląd kontaktów CRM (tylko odczyt, do wyboru nabywcy na fakturze).',
    review: 'Podgląd kontaktów dodany 16.12.2026 na potrzeby faktur. Może się jeszcze zmienić, np. na dostęp tylko do nabywców.',
  },
  { role: 'marketing', label: 'Marketing', scope: 'Kampanie, kanały, plan treści, blog, leady z kalkulatora i kontakty CRM.' },
]
