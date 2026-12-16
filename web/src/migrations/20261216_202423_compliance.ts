import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   DO $$ BEGIN CREATE TYPE "public"."enum_listings_rejection_reason" AS ENUM('incomplete', 'unverifiable', 'duplicate', 'misleading', 'prohibited', 'no_right', 'other'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN CREATE TYPE "public"."enum_invoices_vat_treatment" AS ENUM('domestic', 'eu_b2b', 'eu_b2c', 'non_eu'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  ALTER TABLE "invoices_items" ALTER COLUMN "vat_rate" DROP DEFAULT;
  ALTER TABLE "company_details" ALTER COLUMN "default_vat_rate" SET DEFAULT 18;
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "rejection_reason" "enum_listings_rejection_reason";
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "rejected_at" timestamp(3) with time zone;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "consents_terms_version" varchar;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "consents_terms_accepted_at" timestamp(3) with time zone;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "consents_marketing" boolean;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "consents_marketing_at" timestamp(3) with time zone;
  ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "marketing_consent" boolean;
  ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "marketing_consent_at" timestamp(3) with time zone;
  ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "marketing_consent_source" varchar;
  ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "unsubscribed_at" timestamp(3) with time zone;
  ALTER TABLE "buyer_leads" ADD COLUMN IF NOT EXISTS "marketing_consent" boolean;
  ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "vat_treatment" "enum_invoices_vat_treatment" DEFAULT 'domestic';
  ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "customer_vat_id" varchar;
  ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "vat_note" varchar;
  ALTER TABLE "company_details" ADD COLUMN IF NOT EXISTS "privacy_email" varchar;
  CREATE INDEX IF NOT EXISTS "contacts_marketing_consent_idx" ON "contacts" USING btree ("marketing_consent");
  UPDATE "company_details" SET "default_vat_rate" = 18 WHERE "default_vat_rate" = 20;
`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX IF EXISTS "contacts_marketing_consent_idx";
  ALTER TABLE "invoices_items" ALTER COLUMN "vat_rate" SET DEFAULT 0;
  ALTER TABLE "company_details" ALTER COLUMN "default_vat_rate" SET DEFAULT 20;
  ALTER TABLE "listings" DROP COLUMN IF EXISTS "rejection_reason";
  ALTER TABLE "listings" DROP COLUMN IF EXISTS "rejected_at";
  ALTER TABLE "users" DROP COLUMN IF EXISTS "consents_terms_version";
  ALTER TABLE "users" DROP COLUMN IF EXISTS "consents_terms_accepted_at";
  ALTER TABLE "users" DROP COLUMN IF EXISTS "consents_marketing";
  ALTER TABLE "users" DROP COLUMN IF EXISTS "consents_marketing_at";
  ALTER TABLE "contacts" DROP COLUMN IF EXISTS "marketing_consent";
  ALTER TABLE "contacts" DROP COLUMN IF EXISTS "marketing_consent_at";
  ALTER TABLE "contacts" DROP COLUMN IF EXISTS "marketing_consent_source";
  ALTER TABLE "contacts" DROP COLUMN IF EXISTS "unsubscribed_at";
  ALTER TABLE "buyer_leads" DROP COLUMN IF EXISTS "marketing_consent";
  ALTER TABLE "invoices" DROP COLUMN IF EXISTS "vat_treatment";
  ALTER TABLE "invoices" DROP COLUMN IF EXISTS "customer_vat_id";
  ALTER TABLE "invoices" DROP COLUMN IF EXISTS "vat_note";
  ALTER TABLE "company_details" DROP COLUMN IF EXISTS "privacy_email";
  DROP TYPE IF EXISTS "public"."enum_listings_rejection_reason";
  DROP TYPE IF EXISTS "public"."enum_invoices_vat_treatment";`)
}
