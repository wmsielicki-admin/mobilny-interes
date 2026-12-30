import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Mapa i analiza konkurencji. Idempotentna: bezpieczna po częściowym wykonaniu.
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   DO $$ BEGIN CREATE TYPE "public"."enum_listings_business_kind" AS ENUM('restaurant', 'cafe', 'fast_food', 'bar', 'bakery', 'hotel', 'guest_house', 'hostel', 'apartment', 'hairdresser', 'beauty', 'fitness', 'pharmacy', 'dentist', 'clinic', 'veterinary', 'car_repair', 'car_sales', 'car_wash', 'car_rental', 'bicycle', 'bicycle_rental', 'grocery', 'fashion', 'home', 'florist', 'laundry', 'tailor', 'print', 'kindergarten', 'language_school', 'driving_school', 'carpenter', 'installer', 'builder', 'brewery'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN CREATE TYPE "public"."enum_listings_cuisine" AS ENUM('spanish', 'italian', 'portuguese', 'polish', 'german', 'french', 'greek', 'mediterranean', 'kebab', 'japanese', 'chinese', 'asian', 'indian', 'burger', 'steak', 'latin', 'seafood', 'eastern', 'vegetarian', 'regional'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN CREATE TYPE "public"."enum_listings_location_visibility" AS ENUM('area', 'exact'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  CREATE TABLE IF NOT EXISTS "area_analyses" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"listing_id" numeric NOT NULL,
  	"input_key" varchar NOT NULL,
  	"data" jsonb NOT NULL,
  	"fetched_at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "business_kind" "enum_listings_business_kind";
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "cuisine" "enum_listings_cuisine";
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "address" varchar;
  ALTER TABLE "listings" ADD COLUMN IF NOT EXISTS "location_visibility" "enum_listings_location_visibility" DEFAULT 'area';
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "area_analyses_id" integer;
  CREATE UNIQUE INDEX IF NOT EXISTS "area_analyses_listing_id_idx" ON "area_analyses" USING btree ("listing_id");
  CREATE INDEX IF NOT EXISTS "area_analyses_updated_at_idx" ON "area_analyses" USING btree ("updated_at");
  CREATE INDEX IF NOT EXISTS "area_analyses_created_at_idx" ON "area_analyses" USING btree ("created_at");
  DO $$ BEGIN ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_area_analyses_fk" FOREIGN KEY ("area_analyses_id") REFERENCES "public"."area_analyses"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN null; END $$;
  CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_area_analyses_id_idx" ON "payload_locked_documents_rels" USING btree ("area_analyses_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE IF EXISTS "area_analyses" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_area_analyses_fk";
  
  DROP INDEX IF EXISTS "payload_locked_documents_rels_area_analyses_id_idx";
  ALTER TABLE "listings" DROP COLUMN IF EXISTS "business_kind";
  ALTER TABLE "listings" DROP COLUMN IF EXISTS "cuisine";
  ALTER TABLE "listings" DROP COLUMN IF EXISTS "address";
  ALTER TABLE "listings" DROP COLUMN IF EXISTS "location_visibility";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "area_analyses_id";
  DROP TYPE IF EXISTS "public"."enum_listings_business_kind";
  DROP TYPE IF EXISTS "public"."enum_listings_cuisine";
  DROP TYPE IF EXISTS "public"."enum_listings_location_visibility";`)
}
