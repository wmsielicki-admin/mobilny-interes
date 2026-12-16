import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_listings_documents" AS ENUM('financials', 'tax', 'bank', 'lease', 'licences', 'equipment', 'contracts');
  CREATE TYPE "public"."enum_listings_legal_form" AS ENUM('sole', 'llc', 'partnership', 'jsc', 'other');
  CREATE TYPE "public"."enum_listings_deal_type" AS ENUM('shares', 'assets', 'open');
  CREATE TYPE "public"."enum_listings_premises_type" AS ENUM('leased', 'owned', 'none');
  CREATE TABLE "listings_financial_history" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"year" numeric NOT NULL,
  	"revenue" numeric,
  	"profit" numeric
  );
  
  CREATE TABLE "listings_documents" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_listings_documents",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  ALTER TABLE "listings" ADD COLUMN "legal_form" "enum_listings_legal_form";
  ALTER TABLE "listings" ADD COLUMN "deal_type" "enum_listings_deal_type";
  ALTER TABLE "listings" ADD COLUMN "rent_monthly" numeric;
  ALTER TABLE "listings" ADD COLUMN "utilities_monthly" numeric;
  ALTER TABLE "listings" ADD COLUMN "other_costs_monthly" numeric;
  ALTER TABLE "listings" ADD COLUMN "premises_type" "enum_listings_premises_type";
  ALTER TABLE "listings" ADD COLUMN "premises_area" numeric;
  ALTER TABLE "listings" ADD COLUMN "lease_until" timestamp(3) with time zone;
  ALTER TABLE "listings" ADD COLUMN "handover_weeks" numeric;
  ALTER TABLE "listings_locales" ADD COLUMN "equipment" varchar;
  ALTER TABLE "listings_locales" ADD COLUMN "customer_base" varchar;
  ALTER TABLE "listings_financial_history" ADD CONSTRAINT "listings_financial_history_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "listings_documents" ADD CONSTRAINT "listings_documents_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "listings_financial_history_order_idx" ON "listings_financial_history" USING btree ("_order");
  CREATE INDEX "listings_financial_history_parent_id_idx" ON "listings_financial_history" USING btree ("_parent_id");
  CREATE INDEX "listings_documents_order_idx" ON "listings_documents" USING btree ("order");
  CREATE INDEX "listings_documents_parent_idx" ON "listings_documents" USING btree ("parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "listings_financial_history" CASCADE;
  DROP TABLE "listings_documents" CASCADE;
  ALTER TABLE "listings" DROP COLUMN "legal_form";
  ALTER TABLE "listings" DROP COLUMN "deal_type";
  ALTER TABLE "listings" DROP COLUMN "rent_monthly";
  ALTER TABLE "listings" DROP COLUMN "utilities_monthly";
  ALTER TABLE "listings" DROP COLUMN "other_costs_monthly";
  ALTER TABLE "listings" DROP COLUMN "premises_type";
  ALTER TABLE "listings" DROP COLUMN "premises_area";
  ALTER TABLE "listings" DROP COLUMN "lease_until";
  ALTER TABLE "listings" DROP COLUMN "handover_weeks";
  ALTER TABLE "listings_locales" DROP COLUMN "equipment";
  ALTER TABLE "listings_locales" DROP COLUMN "customer_base";
  DROP TYPE "public"."enum_listings_documents";
  DROP TYPE "public"."enum_listings_legal_form";
  DROP TYPE "public"."enum_listings_deal_type";
  DROP TYPE "public"."enum_listings_premises_type";`)
}
