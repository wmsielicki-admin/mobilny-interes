import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_listings_rejection_reason" AS ENUM('incomplete', 'unverifiable', 'duplicate', 'misleading', 'prohibited', 'no_right', 'other');
  CREATE TYPE "public"."enum_invoices_vat_treatment" AS ENUM('domestic', 'eu_b2b', 'eu_b2c', 'non_eu');
  ALTER TABLE "invoices_items" ALTER COLUMN "vat_rate" DROP DEFAULT;
  ALTER TABLE "company_details" ALTER COLUMN "default_vat_rate" SET DEFAULT 18;
  ALTER TABLE "listings" ADD COLUMN "rejection_reason" "enum_listings_rejection_reason";
  ALTER TABLE "listings" ADD COLUMN "rejection_message" varchar;
  ALTER TABLE "listings" ADD COLUMN "rejected_at" timestamp(3) with time zone;
  ALTER TABLE "users" ADD COLUMN "consents_terms_version" varchar;
  ALTER TABLE "users" ADD COLUMN "consents_terms_accepted_at" timestamp(3) with time zone;
  ALTER TABLE "users" ADD COLUMN "consents_marketing" boolean;
  ALTER TABLE "users" ADD COLUMN "consents_marketing_at" timestamp(3) with time zone;
  ALTER TABLE "contacts" ADD COLUMN "marketing_consent" boolean;
  ALTER TABLE "contacts" ADD COLUMN "marketing_consent_at" timestamp(3) with time zone;
  ALTER TABLE "contacts" ADD COLUMN "marketing_consent_source" varchar;
  ALTER TABLE "contacts" ADD COLUMN "unsubscribed_at" timestamp(3) with time zone;
  ALTER TABLE "buyer_leads" ADD COLUMN "marketing_consent" boolean;
  ALTER TABLE "invoices" ADD COLUMN "vat_treatment" "enum_invoices_vat_treatment" DEFAULT 'domestic';
  ALTER TABLE "invoices" ADD COLUMN "customer_vat_id" varchar;
  ALTER TABLE "invoices" ADD COLUMN "vat_note" varchar;
  ALTER TABLE "company_details" ADD COLUMN "privacy_email" varchar;
  CREATE INDEX "contacts_marketing_consent_idx" ON "contacts" USING btree ("marketing_consent");
  -- Stawka 20% była domyślną wartością (austriacką), nie wyborem: Malta ma 18%
  UPDATE "company_details" SET "default_vat_rate" = 18 WHERE "default_vat_rate" = 20;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "contacts_marketing_consent_idx";
  ALTER TABLE "invoices_items" ALTER COLUMN "vat_rate" SET DEFAULT 0;
  ALTER TABLE "company_details" ALTER COLUMN "default_vat_rate" SET DEFAULT 20;
  ALTER TABLE "listings" DROP COLUMN "rejection_reason";
  ALTER TABLE "listings" DROP COLUMN "rejection_message";
  ALTER TABLE "listings" DROP COLUMN "rejected_at";
  ALTER TABLE "users" DROP COLUMN "consents_terms_version";
  ALTER TABLE "users" DROP COLUMN "consents_terms_accepted_at";
  ALTER TABLE "users" DROP COLUMN "consents_marketing";
  ALTER TABLE "users" DROP COLUMN "consents_marketing_at";
  ALTER TABLE "contacts" DROP COLUMN "marketing_consent";
  ALTER TABLE "contacts" DROP COLUMN "marketing_consent_at";
  ALTER TABLE "contacts" DROP COLUMN "marketing_consent_source";
  ALTER TABLE "contacts" DROP COLUMN "unsubscribed_at";
  ALTER TABLE "buyer_leads" DROP COLUMN "marketing_consent";
  ALTER TABLE "invoices" DROP COLUMN "vat_treatment";
  ALTER TABLE "invoices" DROP COLUMN "customer_vat_id";
  ALTER TABLE "invoices" DROP COLUMN "vat_note";
  ALTER TABLE "company_details" DROP COLUMN "privacy_email";
  DROP TYPE "public"."enum_listings_rejection_reason";
  DROP TYPE "public"."enum_invoices_vat_treatment";`)
}
