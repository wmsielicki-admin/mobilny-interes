import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "users" ALTER COLUMN "preferred_language" SET DEFAULT 'pl';
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "seller_message" varchar;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email_verified" boolean DEFAULT false;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email_verify_hash" varchar;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email_verify_expires" timestamp(3) with time zone;
  CREATE INDEX IF NOT EXISTS "users_email_verify_hash_idx" ON "users" USING btree ("email_verify_hash");
  -- Konta założone przed wprowadzeniem potwierdzania adresu traktujemy jako potwierdzone
  UPDATE "users" SET "email_verified" = true;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "users_email_verify_hash_idx";
  ALTER TABLE "users" ALTER COLUMN "preferred_language" SET DEFAULT 'en';
  ALTER TABLE "listings" DROP COLUMN "seller_message";
  ALTER TABLE "users" DROP COLUMN "email_verified";
  ALTER TABLE "users" DROP COLUMN "email_verify_hash";
  ALTER TABLE "users" DROP COLUMN "email_verify_expires";`)
}
