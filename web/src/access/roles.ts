import type { Access, FieldAccess, PayloadRequest } from 'payload'

/**
 * Role w systemie.
 * - staff (dostęp do panelu /admin): admin, editor, finance, marketing
 * - konta publiczne: broker, seller, buyer
 */
export const ROLES = [
  { label: { pl: 'Administrator', en: 'Administrator' }, value: 'admin' },
  { label: { pl: 'Redaktor treści', en: 'Editor' }, value: 'editor' },
  { label: { pl: 'Finanse / księgowość', en: 'Finance' }, value: 'finance' },
  { label: { pl: 'Marketing', en: 'Marketing' }, value: 'marketing' },
  { label: { pl: 'Broker / partner', en: 'Broker / partner' }, value: 'broker' },
  { label: { pl: 'Sprzedający', en: 'Seller' }, value: 'seller' },
  { label: { pl: 'Kupujący', en: 'Buyer' }, value: 'buyer' },
] as const

export type Role = (typeof ROLES)[number]['value']

export const STAFF_ROLES: Role[] = ['admin', 'editor', 'finance', 'marketing']
export const PUBLIC_ROLES: Role[] = ['broker', 'seller', 'buyer']

type MaybeUser = PayloadRequest['user'] | null | undefined

export const hasRole = (user: MaybeUser, ...roles: Role[]): boolean => {
  if (!user || user.collection !== 'users') return false
  const userRoles = ((user as { roles?: Role[] }).roles ?? []) as Role[]
  return userRoles.includes('admin') || userRoles.some((r) => roles.includes(r))
}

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
