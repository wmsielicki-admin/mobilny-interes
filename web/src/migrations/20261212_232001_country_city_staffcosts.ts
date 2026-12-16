import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

import { countryCodeFromName } from '../lib/countries'

export async function up({ db, payload }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`CREATE TYPE "public"."enum_listings_country" AS ENUM('AD', 'AE', 'AF', 'AG', 'AI', 'AL', 'AM', 'AO', 'AR', 'AT', 'AU', 'AW', 'AZ', 'BA', 'BB', 'BD', 'BE', 'BF', 'BG', 'BH', 'BI', 'BJ', 'BM', 'BN', 'BO', 'BR', 'BS', 'BT', 'BW', 'BY', 'BZ', 'CA', 'CD', 'CF', 'CG', 'CH', 'CI', 'CL', 'CM', 'CN', 'CO', 'CR', 'CU', 'CV', 'CY', 'CZ', 'DE', 'DJ', 'DK', 'DM', 'DO', 'DZ', 'EC', 'EE', 'EG', 'ER', 'ES', 'ET', 'FI', 'FJ', 'FM', 'FR', 'GA', 'GB', 'GD', 'GE', 'GH', 'GI', 'GM', 'GN', 'GQ', 'GR', 'GT', 'GW', 'GY', 'HK', 'HN', 'HR', 'HT', 'HU', 'ID', 'IE', 'IL', 'IN', 'IQ', 'IR', 'IS', 'IT', 'JM', 'JO', 'JP', 'KE', 'KG', 'KH', 'KI', 'KM', 'KN', 'KR', 'KW', 'KY', 'KZ', 'LA', 'LB', 'LC', 'LI', 'LK', 'LR', 'LS', 'LT', 'LU', 'LV', 'LY', 'MA', 'MC', 'MD', 'ME', 'MG', 'MK', 'ML', 'MM', 'MN', 'MO', 'MR', 'MT', 'MU', 'MV', 'MW', 'MX', 'MY', 'MZ', 'NA', 'NE', 'NG', 'NI', 'NL', 'NO', 'NP', 'NZ', 'OM', 'PA', 'PE', 'PG', 'PH', 'PK', 'PL', 'PR', 'PS', 'PT', 'PY', 'QA', 'RO', 'RS', 'RU', 'RW', 'SA', 'SB', 'SC', 'SD', 'SE', 'SG', 'SI', 'SK', 'SL', 'SM', 'SN', 'SO', 'SR', 'SS', 'ST', 'SV', 'SY', 'SZ', 'TC', 'TD', 'TG', 'TH', 'TJ', 'TL', 'TM', 'TN', 'TO', 'TR', 'TT', 'TV', 'TW', 'TZ', 'UA', 'UG', 'US', 'UY', 'UZ', 'VA', 'VC', 'VE', 'VG', 'VN', 'VU', 'WS', 'XK', 'YE', 'ZA', 'ZM', 'ZW');`)

  // 1. Kraje: dotychczasowy tekst („Portugal”, „Polska”) zamieniamy na kod ISO.
  const { rows } = await db.execute(sql`SELECT "id", "country", "city" FROM "listings"`)
  for (const row of rows as { id: number; country: string | null; city: string | null }[]) {
    const code = countryCodeFromName(row.country)
    if (code) {
      await db.execute(sql`UPDATE "listings" SET "country" = ${code} WHERE "id" = ${row.id}`)
    } else {
      // Nieznana nazwa: nic nie ginie, trafia do miasta, kraj do poprawienia w panelu
      payload.logger.warn(`Listing ${row.id}: unknown country "${row.country}", set to PL, original kept in city`)
      const city = [row.city, row.country].filter(Boolean).join(', ')
      await db.execute(sql`UPDATE "listings" SET "country" = 'PL', "city" = ${city} WHERE "id" = ${row.id}`)
    }
  }

  // 2. Miasto w każdej wersji językowej (przeniesienie bez utraty danych)
  await db.execute(sql`
  ALTER TABLE "listings" ADD COLUMN "employee_costs_monthly" numeric;
  ALTER TABLE "listings_locales" ADD COLUMN "city" varchar;
  UPDATE "listings_locales" ll SET "city" = l."city" FROM "listings" l WHERE ll."_parent_id" = l."id";`)

  // 3. Polskie nazwy miast w ofertach demonstracyjnych i koszty pracowników
  for (const [en, pl] of [['Lisbon', 'Lizbona'], ['Vienna', 'Wiedeń'], ['Munich', 'Monachium']]) {
    await db.execute(sql`UPDATE "listings_locales" SET "city" = ${pl} WHERE "city" = ${en} AND "_locale" = 'pl'`)
  }
  for (const [title, cost] of [
    ['Rodzinna kawiarnia z tarasem na starówce Lizbony', 9800],
    ['Serwis i wypożyczalnia rowerów nad Dunajem', 7600],
    ['Butikowy pensjonat (8 pokoi) w regionie Walencji', 8400],
    ['Warsztat samochodowy z dwoma stanowiskami', 16500],
  ] as const) {
    await db.execute(sql`UPDATE "listings" SET "employee_costs_monthly" = ${cost}
      WHERE "employee_costs_monthly" IS NULL AND "id" IN (SELECT "_parent_id" FROM "listings_locales" WHERE "title" = ${title} AND "_locale" = 'pl')`)
  }

  await db.execute(sql`
  ALTER TABLE "listings" ALTER COLUMN "country" SET DATA TYPE "public"."enum_listings_country" USING "country"::"public"."enum_listings_country";
  ALTER TABLE "listings" DROP COLUMN "city";`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "listings" ALTER COLUMN "country" SET DATA TYPE varchar;
  ALTER TABLE "listings" ADD COLUMN "city" varchar;
  UPDATE "listings" l SET "city" = ll."city" FROM "listings_locales" ll WHERE ll."_parent_id" = l."id" AND ll."_locale" = 'en';
  ALTER TABLE "listings" DROP COLUMN "employee_costs_monthly";
  ALTER TABLE "listings_locales" DROP COLUMN "city";
  DROP TYPE "public"."enum_listings_country";`)
}
