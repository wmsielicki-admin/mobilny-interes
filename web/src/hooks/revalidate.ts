import { revalidateTag } from 'next/cache'
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook } from 'payload'

/**
 * Po każdej zmianie w bazie unieważniamy publiczne dane w pamięci podręcznej (src/lib/publicData.ts),
 * żeby zmiana była widoczna na stronie od razu, a nie dopiero po kilku minutach.
 * Poza serwerem Next (np. skrypt seed) revalidateTag nie działa: wtedy po prostu nic nie robimy,
 * pamięć podręczna i tak wygasa sama.
 */
export function revalidate(...tags: string[]) {
  for (const tag of tags) {
    try {
      revalidateTag(tag, { expire: 0 })
    } catch {
      // poza kontekstem Next
    }
  }
}

export const revalidateAfterChange =
  (...tags: string[]): CollectionAfterChangeHook =>
  ({ doc }) => {
    revalidate(...tags)
    return doc
  }

export const revalidateAfterDelete =
  (...tags: string[]): CollectionAfterDeleteHook =>
  ({ doc }) => {
    revalidate(...tags)
    return doc
  }

export const revalidateGlobal =
  (...tags: string[]): GlobalAfterChangeHook =>
  ({ doc }) => {
    revalidate(...tags)
    return doc
  }
