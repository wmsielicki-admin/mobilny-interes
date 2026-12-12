import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_listings_industry" ADD VALUE 'automotive' BEFORE 'transport';
  ALTER TYPE "public"."enum_users_buyer_profile_industries" ADD VALUE 'automotive' BEFORE 'transport';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "listings" ALTER COLUMN "industry" SET DATA TYPE text;
  DROP TYPE "public"."enum_listings_industry";
  CREATE TYPE "public"."enum_listings_industry" AS ENUM('hospitality', 'retail', 'services', 'health', 'manufacturing', 'construction', 'transport', 'tourism', 'it', 'education', 'agriculture', 'other');
  ALTER TABLE "listings" ALTER COLUMN "industry" SET DATA TYPE "public"."enum_listings_industry" USING "industry"::"public"."enum_listings_industry";
  ALTER TABLE "users_buyer_profile_industries" ALTER COLUMN "value" SET DATA TYPE text;
  DROP TYPE "public"."enum_users_buyer_profile_industries";
  CREATE TYPE "public"."enum_users_buyer_profile_industries" AS ENUM('hospitality', 'retail', 'services', 'health', 'manufacturing', 'construction', 'transport', 'tourism', 'it', 'education', 'agriculture', 'other');
  ALTER TABLE "users_buyer_profile_industries" ALTER COLUMN "value" SET DATA TYPE "public"."enum_users_buyer_profile_industries" USING "value"::"public"."enum_users_buyer_profile_industries";`)
}
