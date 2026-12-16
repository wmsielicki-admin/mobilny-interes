import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "company_details" ADD COLUMN "email" varchar;
  ALTER TABLE "company_details" ADD COLUMN "phone" varchar;
  ALTER TABLE "company_details" ADD COLUMN "website" varchar;
  ALTER TABLE "company_details" ADD COLUMN "logo_id" integer;
  ALTER TABLE "company_details" ADD COLUMN "footer_show_contact" boolean DEFAULT true;
  ALTER TABLE "company_details" ADD COLUMN "footer_show_bank" boolean DEFAULT true;
  ALTER TABLE "company_details" ADD CONSTRAINT "company_details_logo_id_media_id_fk" FOREIGN KEY ("logo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "company_details_logo_idx" ON "company_details" USING btree ("logo_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "company_details" DROP CONSTRAINT "company_details_logo_id_media_id_fk";
  
  DROP INDEX "company_details_logo_idx";
  ALTER TABLE "company_details" DROP COLUMN "email";
  ALTER TABLE "company_details" DROP COLUMN "phone";
  ALTER TABLE "company_details" DROP COLUMN "website";
  ALTER TABLE "company_details" DROP COLUMN "logo_id";
  ALTER TABLE "company_details" DROP COLUMN "footer_show_contact";
  ALTER TABLE "company_details" DROP COLUMN "footer_show_bank";`)
}
