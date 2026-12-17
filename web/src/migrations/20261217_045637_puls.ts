import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "puls_firms" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"settings" jsonb,
  	"saldeo" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "puls_firms_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"users_id" integer
  );
  
  CREATE TABLE "puls_months" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"firm_id" integer NOT NULL,
  	"month" varchar NOT NULL,
  	"lines" jsonb,
  	"imports" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "puls_firms_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "puls_months_id" integer;
  ALTER TABLE "puls_firms_rels" ADD CONSTRAINT "puls_firms_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."puls_firms"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "puls_firms_rels" ADD CONSTRAINT "puls_firms_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "puls_months" ADD CONSTRAINT "puls_months_firm_id_puls_firms_id_fk" FOREIGN KEY ("firm_id") REFERENCES "public"."puls_firms"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "puls_firms_updated_at_idx" ON "puls_firms" USING btree ("updated_at");
  CREATE INDEX "puls_firms_created_at_idx" ON "puls_firms" USING btree ("created_at");
  CREATE INDEX "puls_firms_rels_order_idx" ON "puls_firms_rels" USING btree ("order");
  CREATE INDEX "puls_firms_rels_parent_idx" ON "puls_firms_rels" USING btree ("parent_id");
  CREATE INDEX "puls_firms_rels_path_idx" ON "puls_firms_rels" USING btree ("path");
  CREATE INDEX "puls_firms_rels_users_id_idx" ON "puls_firms_rels" USING btree ("users_id");
  CREATE INDEX "puls_months_firm_idx" ON "puls_months" USING btree ("firm_id");
  CREATE INDEX "puls_months_month_idx" ON "puls_months" USING btree ("month");
  CREATE INDEX "puls_months_updated_at_idx" ON "puls_months" USING btree ("updated_at");
  CREATE INDEX "puls_months_created_at_idx" ON "puls_months" USING btree ("created_at");
  CREATE UNIQUE INDEX "firm_month_idx" ON "puls_months" USING btree ("firm_id","month");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_puls_firms_fk" FOREIGN KEY ("puls_firms_id") REFERENCES "public"."puls_firms"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_puls_months_fk" FOREIGN KEY ("puls_months_id") REFERENCES "public"."puls_months"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_puls_firms_id_idx" ON "payload_locked_documents_rels" USING btree ("puls_firms_id");
  CREATE INDEX "payload_locked_documents_rels_puls_months_id_idx" ON "payload_locked_documents_rels" USING btree ("puls_months_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "puls_firms" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "puls_firms_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "puls_months" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "puls_firms" CASCADE;
  DROP TABLE "puls_firms_rels" CASCADE;
  DROP TABLE "puls_months" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_puls_firms_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_puls_months_fk";
  
  DROP INDEX "payload_locked_documents_rels_puls_firms_id_idx";
  DROP INDEX "payload_locked_documents_rels_puls_months_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "puls_firms_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "puls_months_id";`)
}
