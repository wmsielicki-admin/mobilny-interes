import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Odporna na częściowe wykonanie: baza produkcyjna miała już część typów po przerwanym wdrożeniu.
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   DO $$ BEGIN CREATE TYPE "public"."enum_listings_listing_plan" AS ENUM('standard', 'premium', 'broker', 'free'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN CREATE TYPE "public"."enum_listings_fee_mode" AS ENUM('standard', 'percent', 'fixed', 'none'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN CREATE TYPE "public"."enum_conversations_status" AS ENUM('open', 'review', 'closed'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN CREATE TYPE "public"."enum_conversations_deal_status" AS ENUM('none', 'negotiating', 'closed', 'failed'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN CREATE TYPE "public"."enum_conversations_deal_sale_currency" AS ENUM('EUR', 'USD', 'GBP', 'CHF', 'PLN', 'AED'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN CREATE TYPE "public"."enum_messages_flags" AS ENUM('email', 'phone', 'link', 'messenger', 'offPlatform', 'meeting'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN CREATE TYPE "public"."enum_messages_kind" AS ENUM('text', 'meeting', 'system'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN CREATE TYPE "public"."enum_messages_status" AS ENUM('delivered', 'blocked'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN CREATE TYPE "public"."enum_pricing_currency" AS ENUM('PLN', 'EUR'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  CREATE TABLE IF NOT EXISTS "conversations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"listing_id" integer NOT NULL,
  	"buyer_id" integer NOT NULL,
  	"seller_id" integer NOT NULL,
  	"status" "enum_conversations_status" DEFAULT 'open',
  	"contact_unlocked" boolean DEFAULT false,
  	"unlock_note" varchar,
  	"unlocked_at" timestamp(3) with time zone,
  	"unlocked_by_id" integer,
  	"blocked_attempts" numeric DEFAULT 0,
  	"meeting_requested_at" timestamp(3) with time zone,
  	"last_message_at" timestamp(3) with time zone,
  	"buyer_unread" numeric DEFAULT 0,
  	"seller_unread" numeric DEFAULT 0,
  	"internal_notes" varchar,
  	"deal_status" "enum_conversations_deal_status" DEFAULT 'none',
  	"deal_sale_price" numeric,
  	"deal_sale_currency" "enum_conversations_deal_sale_currency",
  	"deal_closed_at" timestamp(3) with time zone,
  	"deal_commission_manual" boolean,
  	"deal_commission_due" numeric,
  	"deal_commission_currency" varchar,
  	"deal_commission_basis" varchar,
  	"deal_commission_note" varchar,
  	"deal_invoice_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE IF NOT EXISTS "messages_flags" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_messages_flags",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE IF NOT EXISTS "messages" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"conversation_id" integer NOT NULL,
  	"sender_id" integer,
  	"kind" "enum_messages_kind" DEFAULT 'text',
  	"body" varchar NOT NULL,
  	"status" "enum_messages_status" DEFAULT 'delivered',
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE IF NOT EXISTS "pricing_tiers" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"up_to" numeric,
  	"rate" numeric NOT NULL
  );
  
  CREATE TABLE IF NOT EXISTS "pricing" (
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
  
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "listing_plan" "enum_listings_listing_plan" DEFAULT 'standard';
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "listing_fee" numeric;
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "fee_mode" "enum_listings_fee_mode" DEFAULT 'standard';
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "custom_rate" numeric;
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "custom_minimum" numeric;
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "custom_fixed" numeric;
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "terms_agreed_at" timestamp(3) with time zone;
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "terms_note" varchar;
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "commission_preview" varchar;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "conversations_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "messages_id" integer;
  DO $$ BEGIN ALTER TABLE "conversations" ADD CONSTRAINT "conversations_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object OR duplicate_table THEN null; END $$;
  DO $$ BEGIN ALTER TABLE "conversations" ADD CONSTRAINT "conversations_buyer_id_users_id_fk" FOREIGN KEY ("buyer_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object OR duplicate_table THEN null; END $$;
  DO $$ BEGIN ALTER TABLE "conversations" ADD CONSTRAINT "conversations_seller_id_users_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object OR duplicate_table THEN null; END $$;
  DO $$ BEGIN ALTER TABLE "conversations" ADD CONSTRAINT "conversations_unlocked_by_id_users_id_fk" FOREIGN KEY ("unlocked_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object OR duplicate_table THEN null; END $$;
  DO $$ BEGIN ALTER TABLE "conversations" ADD CONSTRAINT "conversations_deal_invoice_id_invoices_id_fk" FOREIGN KEY ("deal_invoice_id") REFERENCES "public"."invoices"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object OR duplicate_table THEN null; END $$;
  DO $$ BEGIN ALTER TABLE "messages_flags" ADD CONSTRAINT "messages_flags_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."messages"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object OR duplicate_table THEN null; END $$;
  DO $$ BEGIN ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object OR duplicate_table THEN null; END $$;
  DO $$ BEGIN ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object OR duplicate_table THEN null; END $$;
  DO $$ BEGIN ALTER TABLE "pricing_tiers" ADD CONSTRAINT "pricing_tiers_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pricing"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object OR duplicate_table THEN null; END $$;
  CREATE INDEX IF NOT EXISTS "conversations_listing_idx" ON "conversations" USING btree ("listing_id");
  CREATE INDEX IF NOT EXISTS "conversations_buyer_idx" ON "conversations" USING btree ("buyer_id");
  CREATE INDEX IF NOT EXISTS "conversations_seller_idx" ON "conversations" USING btree ("seller_id");
  CREATE INDEX IF NOT EXISTS "conversations_status_idx" ON "conversations" USING btree ("status");
  CREATE INDEX IF NOT EXISTS "conversations_unlocked_by_idx" ON "conversations" USING btree ("unlocked_by_id");
  CREATE INDEX IF NOT EXISTS "conversations_last_message_at_idx" ON "conversations" USING btree ("last_message_at");
  CREATE INDEX IF NOT EXISTS "conversations_deal_deal_invoice_idx" ON "conversations" USING btree ("deal_invoice_id");
  CREATE INDEX IF NOT EXISTS "conversations_updated_at_idx" ON "conversations" USING btree ("updated_at");
  CREATE INDEX IF NOT EXISTS "conversations_created_at_idx" ON "conversations" USING btree ("created_at");
  CREATE INDEX IF NOT EXISTS "messages_flags_order_idx" ON "messages_flags" USING btree ("order");
  CREATE INDEX IF NOT EXISTS "messages_flags_parent_idx" ON "messages_flags" USING btree ("parent_id");
  CREATE INDEX IF NOT EXISTS "messages_conversation_idx" ON "messages" USING btree ("conversation_id");
  CREATE INDEX IF NOT EXISTS "messages_sender_idx" ON "messages" USING btree ("sender_id");
  CREATE INDEX IF NOT EXISTS "messages_status_idx" ON "messages" USING btree ("status");
  CREATE INDEX IF NOT EXISTS "messages_updated_at_idx" ON "messages" USING btree ("updated_at");
  CREATE INDEX IF NOT EXISTS "messages_created_at_idx" ON "messages" USING btree ("created_at");
  CREATE INDEX IF NOT EXISTS "pricing_tiers_order_idx" ON "pricing_tiers" USING btree ("_order");
  CREATE INDEX IF NOT EXISTS "pricing_tiers_parent_id_idx" ON "pricing_tiers" USING btree ("_parent_id");
  DO $$ BEGIN ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_conversations_fk" FOREIGN KEY ("conversations_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object OR duplicate_table THEN null; END $$;
  DO $$ BEGIN ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_messages_fk" FOREIGN KEY ("messages_id") REFERENCES "public"."messages"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object OR duplicate_table THEN null; END $$;
  CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_conversations_id_idx" ON "payload_locked_documents_rels" USING btree ("conversations_id");
  CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_messages_id_idx" ON "payload_locked_documents_rels" USING btree ("messages_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "conversations" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "messages_flags" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "messages" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pricing_tiers" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pricing" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "conversations" CASCADE;
  DROP TABLE "messages_flags" CASCADE;
  DROP TABLE "messages" CASCADE;
  DROP TABLE "pricing_tiers" CASCADE;
  DROP TABLE "pricing" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_conversations_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_messages_fk";
  
  DROP INDEX "payload_locked_documents_rels_conversations_id_idx";
  DROP INDEX "payload_locked_documents_rels_messages_id_idx";
  ALTER TABLE "listings" DROP COLUMN "listing_plan";
  ALTER TABLE "listings" DROP COLUMN "listing_fee";
  ALTER TABLE "listings" DROP COLUMN "fee_mode";
  ALTER TABLE "listings" DROP COLUMN "custom_rate";
  ALTER TABLE "listings" DROP COLUMN "custom_minimum";
  ALTER TABLE "listings" DROP COLUMN "custom_fixed";
  ALTER TABLE "listings" DROP COLUMN "terms_agreed_at";
  ALTER TABLE "listings" DROP COLUMN "terms_note";
  ALTER TABLE "listings" DROP COLUMN "commission_preview";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "conversations_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "messages_id";
  DROP TYPE "public"."enum_listings_listing_plan";
  DROP TYPE "public"."enum_listings_fee_mode";
  DROP TYPE "public"."enum_conversations_status";
  DROP TYPE "public"."enum_conversations_deal_status";
  DROP TYPE "public"."enum_conversations_deal_sale_currency";
  DROP TYPE "public"."enum_messages_flags";
  DROP TYPE "public"."enum_messages_kind";
  DROP TYPE "public"."enum_messages_status";
  DROP TYPE "public"."enum_pricing_currency";`)
}
