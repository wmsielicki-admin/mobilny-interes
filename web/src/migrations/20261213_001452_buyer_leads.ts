import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_buyer_leads_industries" AS ENUM('hospitality', 'retail', 'services', 'health', 'manufacturing', 'construction', 'automotive', 'transport', 'tourism', 'it', 'education', 'agriculture', 'other');
  CREATE TYPE "public"."enum_buyer_leads_experience" AS ENUM('none', 'some', 'expert');
  CREATE TYPE "public"."enum_buyer_leads_involvement" AS ENUM('operator', 'part', 'investor');
  CREATE TYPE "public"."enum_buyer_leads_timeline" AS ENUM('asap', '3_6', '12', 'later');
  CREATE TYPE "public"."enum_buyer_leads_status" AS ENUM('new', 'in_progress', 'qualified', 'closed');
  CREATE TABLE "buyer_leads_industries" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_buyer_leads_industries",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "buyer_leads" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"email" varchar NOT NULL,
  	"phone" varchar,
  	"capital" numeric,
  	"financing_pct" numeric,
  	"income" numeric,
  	"max_price" numeric,
  	"min_profit" numeric,
  	"region" varchar,
  	"experience" "enum_buyer_leads_experience",
  	"involvement" "enum_buyer_leads_involvement",
  	"timeline" "enum_buyer_leads_timeline",
  	"relocating" boolean,
  	"message" varchar,
  	"status" "enum_buyer_leads_status" DEFAULT 'new',
  	"user_id" integer,
  	"locale" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "buyer_leads_texts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "buyer_leads_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"listings_id" integer
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "buyer_leads_id" integer;
  ALTER TABLE "buyer_leads_industries" ADD CONSTRAINT "buyer_leads_industries_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."buyer_leads"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "buyer_leads" ADD CONSTRAINT "buyer_leads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "buyer_leads_texts" ADD CONSTRAINT "buyer_leads_texts_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."buyer_leads"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "buyer_leads_rels" ADD CONSTRAINT "buyer_leads_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."buyer_leads"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "buyer_leads_rels" ADD CONSTRAINT "buyer_leads_rels_listings_fk" FOREIGN KEY ("listings_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "buyer_leads_industries_order_idx" ON "buyer_leads_industries" USING btree ("order");
  CREATE INDEX "buyer_leads_industries_parent_idx" ON "buyer_leads_industries" USING btree ("parent_id");
  CREATE INDEX "buyer_leads_user_idx" ON "buyer_leads" USING btree ("user_id");
  CREATE INDEX "buyer_leads_updated_at_idx" ON "buyer_leads" USING btree ("updated_at");
  CREATE INDEX "buyer_leads_created_at_idx" ON "buyer_leads" USING btree ("created_at");
  CREATE INDEX "buyer_leads_texts_order_parent" ON "buyer_leads_texts" USING btree ("order","parent_id");
  CREATE INDEX "buyer_leads_rels_order_idx" ON "buyer_leads_rels" USING btree ("order");
  CREATE INDEX "buyer_leads_rels_parent_idx" ON "buyer_leads_rels" USING btree ("parent_id");
  CREATE INDEX "buyer_leads_rels_path_idx" ON "buyer_leads_rels" USING btree ("path");
  CREATE INDEX "buyer_leads_rels_listings_id_idx" ON "buyer_leads_rels" USING btree ("listings_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_buyer_leads_fk" FOREIGN KEY ("buyer_leads_id") REFERENCES "public"."buyer_leads"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_buyer_leads_id_idx" ON "payload_locked_documents_rels" USING btree ("buyer_leads_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "buyer_leads_industries" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "buyer_leads" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "buyer_leads_texts" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "buyer_leads_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "buyer_leads_industries" CASCADE;
  DROP TABLE "buyer_leads" CASCADE;
  DROP TABLE "buyer_leads_texts" CASCADE;
  DROP TABLE "buyer_leads_rels" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_buyer_leads_fk";
  
  DROP INDEX "payload_locked_documents_rels_buyer_leads_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "buyer_leads_id";
  DROP TYPE "public"."enum_buyer_leads_industries";
  DROP TYPE "public"."enum_buyer_leads_experience";
  DROP TYPE "public"."enum_buyer_leads_involvement";
  DROP TYPE "public"."enum_buyer_leads_timeline";
  DROP TYPE "public"."enum_buyer_leads_status";`)
}
