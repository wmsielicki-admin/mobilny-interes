import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Puls Firmy: własne konta (puls_accounts) zamiast kont Mobilnego Interesu.
 * Osoby z dostępem do firm przenosimy z `users` razem z hasłem (ten sam format PBKDF2)
 * i kodem logowania (2FA), więc logują się dalej tym samym hasłem. Idempotentne.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE IF NOT EXISTS "puls_accounts" (
    "id" serial PRIMARY KEY NOT NULL,
    "email" varchar NOT NULL,
    "name" varchar,
    "superadmin" boolean DEFAULT false,
    "hash" varchar,
    "salt" varchar,
    "session_version" numeric DEFAULT 1,
    "failed_logins" numeric DEFAULT 0,
    "lock_until" timestamp(3) with time zone,
    "reset_hash" varchar,
    "reset_expires" timestamp(3) with time zone,
    "totp_enabled" boolean DEFAULT false,
    "totp_secret" varchar,
    "totp_pending_secret" varchar,
    "totp_backup_codes" jsonb,
    "totp_last_step" numeric,
    "legacy_user" numeric,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS "puls_accounts_email_idx" ON "puls_accounts" USING btree ("email");
  CREATE INDEX IF NOT EXISTS "puls_accounts_reset_hash_idx" ON "puls_accounts" USING btree ("reset_hash");
  CREATE INDEX IF NOT EXISTS "puls_accounts_updated_at_idx" ON "puls_accounts" USING btree ("updated_at");
  CREATE INDEX IF NOT EXISTS "puls_accounts_created_at_idx" ON "puls_accounts" USING btree ("created_at");
  ALTER TABLE "puls_firms_rels" ADD COLUMN IF NOT EXISTS "puls_accounts_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "puls_accounts_id" integer;

  DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'puls_firms_rels' AND column_name = 'users_id') THEN
      -- Konta osób z dostępem do firm (hasło i 2FA bez zmian). Superadministrator Pulsu = superadministrator platformy, który już był w Pulsie.
      INSERT INTO "puls_accounts" ("email", "name", "hash", "salt", "superadmin", "totp_enabled", "totp_secret", "totp_backup_codes", "totp_last_step", "legacy_user")
      SELECT lower(u."email"), u."name", u."hash", u."salt",
        EXISTS (SELECT 1 FROM "users_roles" r WHERE r."parent_id" = u."id" AND r."value"::text = 'superadmin'),
        coalesce(u."two_factor_enabled", false) AND u."two_factor_secret" IS NOT NULL,
        CASE WHEN u."two_factor_enabled" THEN u."two_factor_secret" END,
        CASE WHEN u."two_factor_enabled" THEN u."two_factor_backup_codes" END,
        CASE WHEN u."two_factor_enabled" THEN u."two_factor_last_step" END,
        u."id"
      FROM "users" u
      WHERE u."id" IN (SELECT "users_id" FROM "puls_firms_rels" WHERE "users_id" IS NOT NULL)
      ON CONFLICT ("email") DO NOTHING;
      UPDATE "puls_firms_rels" r SET "puls_accounts_id" = a."id"
      FROM "puls_accounts" a
      WHERE a."legacy_user" = r."users_id" AND r."puls_accounts_id" IS NULL;
      DELETE FROM "puls_firms_rels" WHERE "puls_accounts_id" IS NULL;
      ALTER TABLE "puls_firms_rels" DROP CONSTRAINT IF EXISTS "puls_firms_rels_users_fk";
      DROP INDEX IF EXISTS "puls_firms_rels_users_id_idx";
      ALTER TABLE "puls_firms_rels" DROP COLUMN "users_id";
    END IF;
  END $$;

  DO $$ BEGIN
    ALTER TABLE "puls_firms_rels" ADD CONSTRAINT "puls_firms_rels_puls_accounts_fk" FOREIGN KEY ("puls_accounts_id") REFERENCES "public"."puls_accounts"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  DO $$ BEGIN
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_puls_accounts_fk" FOREIGN KEY ("puls_accounts_id") REFERENCES "public"."puls_accounts"("id") ON DELETE cascade ON UPDATE no action;
  EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  CREATE INDEX IF NOT EXISTS "puls_firms_rels_puls_accounts_id_idx" ON "puls_firms_rels" USING btree ("puls_accounts_id");
  CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_puls_accounts_id_idx" ON "payload_locked_documents_rels" USING btree ("puls_accounts_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "puls_firms_rels" DROP CONSTRAINT IF EXISTS "puls_firms_rels_puls_accounts_fk";
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_puls_accounts_fk";
  DROP INDEX IF EXISTS "puls_firms_rels_puls_accounts_id_idx";
  DROP INDEX IF EXISTS "payload_locked_documents_rels_puls_accounts_id_idx";
  ALTER TABLE "puls_firms_rels" ADD COLUMN IF NOT EXISTS "users_id" integer;
  UPDATE "puls_firms_rels" r SET "users_id" = a."legacy_user" FROM "puls_accounts" a WHERE a."id" = r."puls_accounts_id";
  ALTER TABLE "puls_firms_rels" DROP COLUMN IF EXISTS "puls_accounts_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "puls_accounts_id";
  DROP TABLE IF EXISTS "puls_accounts" CASCADE;
  `)
}
