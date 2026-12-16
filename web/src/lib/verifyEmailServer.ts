import { getPayloadClient } from './payload'
import { hashToken } from './verifyEmail'

/** Sprawdza token z linku i oznacza adres jako potwierdzony. Ponowne kliknięcie ważnego linku też kończy się sukcesem. */
export async function confirmEmailToken(token: string): Promise<boolean> {
  if (!/^[\w-]{20,100}$/.test(token)) return false
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: 'users',
    where: { emailVerifyHash: { equals: hashToken(token) } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    showHiddenFields: true,
  })
  const user = docs[0] as { id: number; emailVerified?: boolean | null; emailVerifyExpires?: string | null } | undefined
  if (!user) return false
  if (user.emailVerified) return true
  if (!user.emailVerifyExpires || new Date(user.emailVerifyExpires).getTime() < Date.now()) return false
  await payload.update({
    collection: 'users',
    id: user.id,
    data: { emailVerified: true } as never,
    overrideAccess: true,
    context: { verifyingEmail: true, skipEmail: true },
  })
  payload.logger.info(`EMAIL potwierdzony: konto ${user.id}`)
  return true
}
