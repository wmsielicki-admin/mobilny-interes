import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_listings_listing_plan" AS ENUM('standard', 'premium', 'broker', 'free');
  CREATE TYPE "public"."enum_listings_fee_mode" AS ENUM('standard', 'percent', 'fixed', 'none');
  CREATE TYPE "public"."enum_conversations_deal_status" AS ENUM('none', 'negotiating', 'closed', 'failed');
  CREATE TYPE "public"."enum_conversations_deal_sale_currency" AS ENUM('EUR', 'USD', 'GBP', 'CHF', 'PLN', 'AED');
  CREATE TYPE "public"."enum_pricing_currency" AS ENUM('PLN', 'EUR');
  CREATE TABLE "pricing_tiers" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"up_to" numeric,
  	"rate" numeric NOT NULL
  );
  
  CREATE TABLE "pricing" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"currency" "enum_pricing_currency" DEFAULT 'PLN',
  	"listing_standard" numeric DEFAULT 299,
  	"listing_premium" numeric DEFAULT 699,
  	"listing_days" numeric DEFAULT 90,
  	"broker_monthly" numeric DEFAULT 499,
  	"minimum" numeric DEFAULT 6000,
  	"protection_months" numeric DEFAULT 24,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "listings" ADD COLUMN "listing_plan" "enum_listings_listing_plan" DEFAULT 'standard';
  ALTER TABLE "listings" ADD COLUMN "listing_fee" numeric;
  ALTER TABLE "listings" ADD COLUMN "fee_mode" "enum_listings_fee_mode" DEFAULT 'standard';
  ALTER TABLE "listings" ADD COLUMN "custom_rate" numeric;
  ALTER TABLE "listings" ADD COLUMN "custom_minimum" numeric;
  ALTER TABLE "listings" ADD COLUMN "custom_fixed" numeric;
  ALTER TABLE "listings" ADD COLUMN "terms_agreed_at" timestamp(3) with time zone;
  ALTER TABLE "listings" ADD COLUMN "terms_note" varchar;
  ALTER TABLE "listings" ADD COLUMN "commission_preview" varchar;
  ALTER TABLE "conversations" ADD COLUMN "deal_status" "enum_conversations_deal_status" DEFAULT 'none';
  ALTER TABLE "conversations" ADD COLUMN "deal_sale_price" numeric;
  ALTER TABLE "conversations" ADD COLUMN "deal_sale_currency" "enum_conversations_deal_sale_currency";
  ALTER TABLE "conversations" ADD COLUMN "deal_closed_at" timestamp(3) with time zone;
  ALTER TABLE "conversations" ADD COLUMN "deal_commission_manual" boolean;
  ALTER TABLE "conversations" ADD COLUMN "deal_commission_due" numeric;
  ALTER TABLE "conversations" ADD COLUMN "deal_commission_currency" varchar;
  ALTER TABLE "conversations" ADD COLUMN "deal_commission_basis" varchar;
  ALTER TABLE "conversations" ADD COLUMN "deal_commission_note" varchar;
  ALTER TABLE "conversations" ADD COLUMN "deal_invoice_id" integer;
  ALTER TABLE "pricing_tiers" ADD CONSTRAINT "pricing_tiers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pricing"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "pricing_tiers_order_idx" ON "pricing_tiers" USING btree ("_order");
  CREATE INDEX "pricing_tiers_parent_id_idx" ON "pricing_tiers" USING btree ("_parent_id");
  ALTER TABLE "conversations" ADD CONSTRAINT "conversations_deal_invoice_id_invoices_id_fk" FOREIGN KEY ("deal_invoice_id") REFERENCES "public"."invoices"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "conversations_deal_deal_invoice_idx" ON "conversations" USING btree ("deal_invoice_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "pricing_tiers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pricing" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "pricing_tiers" CASCADE;
  DROP TABLE "pricing" CASCADE;
  ALTER TABLE "conversations" DROP CONSTRAINT "conversations_deal_invoice_id_invoices_id_fk";
  
  DROP INDEX "conversations_deal_deal_invoice_idx";
  ALTER TABLE "listings" DROP COLUMN "listing_plan";
  ALTER TABLE "listings" DROP COLUMN "listing_fee";
  ALTER TABLE "listings" DROP COLUMN "fee_mode";
  ALTER TABLE "listings" DROP COLUMN "custom_rate";
  ALTER TABLE "listings" DROP COLUMN "custom_minimum";
  ALTER TABLE "listings" DROP COLUMN "custom_fixed";
  ALTER TABLE "listings" DROP COLUMN "terms_agreed_at";
  ALTER TABLE "listings" DROP COLUMN "terms_note";
  ALTER TABLE "listings" DROP COLUMN "commission_preview";
  ALTER TABLE "conversations" DROP COLUMN "deal_status";
  ALTER TABLE "conversations" DROP COLUMN "deal_sale_price";
  ALTER TABLE "conversations" DROP COLUMN "deal_sale_currency";
  ALTER TABLE "conversations" DROP COLUMN "deal_closed_at";
  ALTER TABLE "conversations" DROP COLUMN "deal_commission_manual";
  ALTER TABLE "conversations" DROP COLUMN "deal_commission_due";
  ALTER TABLE "conversations" DROP COLUMN "deal_commission_currency";
  ALTER TABLE "conversations" DROP COLUMN "deal_commission_basis";
  ALTER TABLE "conversations" DROP COLUMN "deal_commission_note";
  ALTER TABLE "conversations" DROP COLUMN "deal_invoice_id";
  DROP TYPE "public"."enum_listings_listing_plan";
  DROP TYPE "public"."enum_listings_fee_mode";
  DROP TYPE "public"."enum_conversations_deal_status";
  DROP TYPE "public"."enum_conversations_deal_sale_currency";
  DROP TYPE "public"."enum_pricing_currency";`)
}
