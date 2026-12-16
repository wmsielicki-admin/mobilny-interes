import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Historia logowań. Idempotentna: bezpieczna przy ponownym uruchomieniu po częściowym wykonaniu.
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   DO $$ BEGIN CREATE TYPE "public"."enum_login_events_outcome" AS ENUM('success', 'failed', 'unknown_email', 'locked', 'twofa_ok', 'twofa_failed'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN CREATE TYPE "public"."enum_login_events_source" AS ENUM('panel', 'site', 'register', 'confirm'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  DO $$ BEGIN CREATE TYPE "public"."enum_login_events_device" AS ENUM('desktop', 'mobile', 'tablet', 'bot', 'unknown'); EXCEPTION WHEN duplicate_object THEN null; END $$;
  CREATE TABLE IF NOT EXISTS "login_events" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"outcome" "enum_login_events_outcome" NOT NULL,
  	"source" "enum_login_events_source",
  	"email" varchar,
  	"user_id" integer,
  	"device" "enum_login_events_device",
  	"browser" varchar,
  	"os" varchar,
  	"ip_masked" varchar,
  	"country" varchar,
  	"new_device" boolean,
  	"ip_hash" varchar,
  	"user_agent" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "login_events_id" integer;
  DO $$ BEGIN ALTER TABLE "login_events" ADD CONSTRAINT "login_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN null; END $$;
  CREATE INDEX IF NOT EXISTS "login_events_outcome_idx" ON "login_events" USING btree ("outcome");
  CREATE INDEX IF NOT EXISTS "login_events_email_idx" ON "login_events" USING btree ("email");
  CREATE INDEX IF NOT EXISTS "login_events_user_idx" ON "login_events" USING btree ("user_id");
  CREATE INDEX IF NOT EXISTS "login_events_ip_hash_idx" ON "login_events" USING btree ("ip_hash");
  CREATE INDEX IF NOT EXISTS "login_events_updated_at_idx" ON "login_events" USING btree ("updated_at");
  CREATE INDEX IF NOT EXISTS "login_events_created_at_idx" ON "login_events" USING btree ("created_at");
  DO $$ BEGIN ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_login_events_fk" FOREIGN KEY ("login_events_id") REFERENCES "public"."login_events"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN null; END $$;
  CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_login_events_id_idx" ON "payload_locked_documents_rels" USING btree ("login_events_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
     DROP TABLE IF EXISTS "login_events" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_login_events_fk";
  
  DROP INDEX IF EXISTS "payload_locked_documents_rels_login_events_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "login_events_id";
  DROP TYPE IF EXISTS "public"."enum_login_events_outcome";
  DROP TYPE IF EXISTS "public"."enum_login_events_source";
  DROP TYPE IF EXISTS "public"."enum_login_events_device";`)
}
