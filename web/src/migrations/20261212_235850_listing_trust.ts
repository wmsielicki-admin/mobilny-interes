import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_listings_flags" AS ENUM('duplicate_photos', 'duplicate_text', 'reported', 'invalid_tax_id');
  CREATE TYPE "public"."enum_reports_reason" AS ENUM('fake', 'scam', 'wrong_data', 'sold', 'other');
  CREATE TYPE "public"."enum_reports_status" AS ENUM('new', 'reviewed', 'dismissed');
  CREATE TABLE "listings_flags" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_listings_flags",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "reports" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"listing_id" integer,
  	"reason" "enum_reports_reason" NOT NULL,
  	"message" varchar,
  	"email" varchar,
  	"reporter_id" integer,
  	"status" "enum_reports_status" DEFAULT 'new',
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "listings" ADD COLUMN "registration_number" varchar;
  ALTER TABLE "listings" ADD COLUMN "verified" boolean;
  ALTER TABLE "listings" ADD COLUMN "verified_at" timestamp(3) with time zone;
  ALTER TABLE "listings" ADD COLUMN "completeness" numeric;
  ALTER TABLE "media" ADD COLUMN "sha256" varchar;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "reports_id" integer;
  ALTER TABLE "listings_flags" ADD CONSTRAINT "listings_flags_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "reports" ADD CONSTRAINT "reports_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "listings_flags_order_idx" ON "listings_flags" USING btree ("order");
  CREATE INDEX "listings_flags_parent_idx" ON "listings_flags" USING btree ("parent_id");
  CREATE INDEX "reports_listing_idx" ON "reports" USING btree ("listing_id");
  CREATE INDEX "reports_reporter_idx" ON "reports" USING btree ("reporter_id");
  CREATE INDEX "reports_updated_at_idx" ON "reports" USING btree ("updated_at");
  CREATE INDEX "reports_created_at_idx" ON "reports" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_reports_fk" FOREIGN KEY ("reports_id") REFERENCES "public"."reports"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "media_sha256_idx" ON "media" USING btree ("sha256");
  CREATE INDEX "payload_locked_documents_rels_reports_id_idx" ON "payload_locked_documents_rels" USING btree ("reports_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "listings_flags" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "reports" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "listings_flags" CASCADE;
  DROP TABLE "reports" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_reports_fk";
  
  DROP INDEX "media_sha256_idx";
  DROP INDEX "payload_locked_documents_rels_reports_id_idx";
  ALTER TABLE "listings" DROP COLUMN "registration_number";
  ALTER TABLE "listings" DROP COLUMN "verified";
  ALTER TABLE "listings" DROP COLUMN "verified_at";
  ALTER TABLE "listings" DROP COLUMN "completeness";
  ALTER TABLE "media" DROP COLUMN "sha256";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "reports_id";
  DROP TYPE "public"."enum_listings_flags";
  DROP TYPE "public"."enum_reports_reason";
  DROP TYPE "public"."enum_reports_status";`)
}
