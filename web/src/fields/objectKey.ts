import type { Field } from 'payload'

/**
 * Klucz pliku w magazynie S3. Wtyczka storage-s3 dodaje to pole sama, gdy jest włączona;
 * dodajemy je zawsze, żeby schemat bazy (i migracje) był taki sam z magazynem i bez niego.
 */
export const objectKeyField: Field = {
  name: '_objectKey',
  type: 'text',
  admin: { hidden: true, readOnly: true, disableBulkEdit: true, disableListColumn: true, disableListFilter: true },
}
