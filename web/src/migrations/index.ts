import * as migration_20261212_201801_initial from './20261212_201801_initial';
import * as migration_20261212_215810_s3_storage from './20261212_215810_s3_storage';
import * as migration_20261212_221429_roles_superadmin_moderator from './20261212_221429_roles_superadmin_moderator';
import * as migration_20261212_230519_saved_listings from './20261212_230519_saved_listings';
import * as migration_20261212_232001_country_city_staffcosts from './20261212_232001_country_city_staffcosts';
import * as migration_20261212_234915_listing_details from './20261212_234915_listing_details';
import * as migration_20261212_235850_listing_trust from './20261212_235850_listing_trust';
import * as migration_20261213_001452_buyer_leads from './20261213_001452_buyer_leads';
import * as migration_20261216_182018_invoice_branding from './20261216_182018_invoice_branding';
import * as migration_20261216_195230_two_factor from './20261216_195230_two_factor';
import * as migration_20261216_200501_messenger_pricing from './20261216_200501_messenger_pricing';
import * as migration_20261216_201229_owner_two_factor_required from './20261216_201229_owner_two_factor_required';
import * as migration_20261216_201547_email_templates from './20261216_201547_email_templates';
import * as migration_20261216_202423_compliance from './20261216_202423_compliance';
import * as migration_20261216_231328_login_events from './20261216_231328_login_events';
import * as migration_20261217_045637_puls from './20261217_045637_puls';
import * as migration_20261217_053725_puls_ksef from './20261217_053725_puls_ksef';
import * as migration_20261217_094157_puls_cash from './20261217_094157_puls_cash';
import * as migration_20261217_110939_puls_texts from './20261217_110939_puls_texts';
import * as migration_20261217_131134_puls_accounts from './20261217_131134_puls_accounts';
import * as migration_20261230_132402_area_analysis from './20261230_132402_area_analysis';

export const migrations = [
  {
    up: migration_20261212_201801_initial.up,
    down: migration_20261212_201801_initial.down,
    name: '20261212_201801_initial',
  },
  {
    up: migration_20261212_215810_s3_storage.up,
    down: migration_20261212_215810_s3_storage.down,
    name: '20261212_215810_s3_storage',
  },
  {
    up: migration_20261212_221429_roles_superadmin_moderator.up,
    down: migration_20261212_221429_roles_superadmin_moderator.down,
    name: '20261212_221429_roles_superadmin_moderator',
  },
  {
    up: migration_20261212_230519_saved_listings.up,
    down: migration_20261212_230519_saved_listings.down,
    name: '20261212_230519_saved_listings',
  },
  {
    up: migration_20261212_232001_country_city_staffcosts.up,
    down: migration_20261212_232001_country_city_staffcosts.down,
    name: '20261212_232001_country_city_staffcosts',
  },
  {
    up: migration_20261212_234915_listing_details.up,
    down: migration_20261212_234915_listing_details.down,
    name: '20261212_234915_listing_details',
  },
  {
    up: migration_20261212_235850_listing_trust.up,
    down: migration_20261212_235850_listing_trust.down,
    name: '20261212_235850_listing_trust',
  },
  {
    up: migration_20261213_001452_buyer_leads.up,
    down: migration_20261213_001452_buyer_leads.down,
    name: '20261213_001452_buyer_leads',
  },
  {
    up: migration_20261216_182018_invoice_branding.up,
    down: migration_20261216_182018_invoice_branding.down,
    name: '20261216_182018_invoice_branding',
  },
  {
    up: migration_20261216_195230_two_factor.up,
    down: migration_20261216_195230_two_factor.down,
    name: '20261216_195230_two_factor',
  },
  {
    up: migration_20261216_200501_messenger_pricing.up,
    down: migration_20261216_200501_messenger_pricing.down,
    name: '20261216_200501_messenger_pricing',
  },
  {
    up: migration_20261216_201229_owner_two_factor_required.up,
    down: migration_20261216_201229_owner_two_factor_required.down,
    name: '20261216_201229_owner_two_factor_required',
  },
  {
    up: migration_20261216_201547_email_templates.up,
    down: migration_20261216_201547_email_templates.down,
    name: '20261216_201547_email_templates',
  },
  {
    up: migration_20261216_202423_compliance.up,
    down: migration_20261216_202423_compliance.down,
    name: '20261216_202423_compliance',
  },
  {
    up: migration_20261216_231328_login_events.up,
    down: migration_20261216_231328_login_events.down,
    name: '20261216_231328_login_events',
  },
  {
    up: migration_20261217_045637_puls.up,
    down: migration_20261217_045637_puls.down,
    name: '20261217_045637_puls',
  },
  {
    up: migration_20261217_053725_puls_ksef.up,
    down: migration_20261217_053725_puls_ksef.down,
    name: '20261217_053725_puls_ksef',
  },
  {
    up: migration_20261217_094157_puls_cash.up,
    down: migration_20261217_094157_puls_cash.down,
    name: '20261217_094157_puls_cash',
  },
  {
    up: migration_20261217_110939_puls_texts.up,
    down: migration_20261217_110939_puls_texts.down,
    name: '20261217_110939_puls_texts',
  },
  {
    up: migration_20261217_131134_puls_accounts.up,
    down: migration_20261217_131134_puls_accounts.down,
    name: '20261217_131134_puls_accounts',
  },
  {
    up: migration_20261230_132402_area_analysis.up,
    down: migration_20261230_132402_area_analysis.down,
    name: '20261230_132402_area_analysis'
  },
];
