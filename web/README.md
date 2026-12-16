# Mobilny Interes – aplikacja (marketplace + panel admina)

Globalna platforma, na której osoby przeprowadzające się przejmują działające firmy.
Część publiczna (ogłoszenia, konta kupujących i sprzedających) i panel admina `/admin`
działają w jednej aplikacji: **Next.js 16 + Payload CMS 3 + PostgreSQL**.

## Panel admina (`/admin`, po polsku)

| Grupa | Co zawiera |
|---|---|
| Pulpit | ogłoszenia do moderacji, nowe zapytania, użytkownicy, przychód i koszty z 30 dni, aktywne kampanie |
| Marketplace | Ogłoszenia (moderacja, statusy, wyróżnienia, dane poufne), Zapytania / leady |
| Społeczność | Użytkownicy, role, profil kupującego, kod polecający, źródło rejestracji (UTM) |
| Treści | Blog i poradniki (szkice, wersje, 4 języki), Media |
| CRM | Kontakty (osoby i firmy) – zakładane automatycznie z każdego zapytania |
| Finanse | Faktury sprzedażowe (numeracja FV/RRRR/NNNN, sumy netto/VAT/brutto), Koszty, Dokumenty (prywatne) |
| Marketing | Kanały promocji, Kampanie (automatyczny link z UTM), Kalendarz publikacji |
| Ustawienia | Ustawienia strony, Dane firmy do faktur |

### Role
- **admin** – wszystko; jedyny, kto nadaje role zespołu.
- **editor** – ogłoszenia, treści, ustawienia strony.
- **finance** – faktury, koszty, dokumenty.
- **marketing** – kanały, kampanie, kalendarz, blog; koszty tylko do dodawania.
- **broker / seller / buyer** – konta publiczne, bez dostępu do `/admin`.

Pierwsze konto założone w systemie (ekran „utwórz pierwszego użytkownika” w `/admin`) zostaje administratorem.
Ogłoszenia dodane przez sprzedających zawsze trafiają do moderacji, a każda ich edycja wraca do moderacji.

### Przygotowane pod CRM i afiliację
- `contacts` jako wspólna baza osób i firm, do której podepniemy pipeline transakcji i historię kontaktów.
- Każdy użytkownik ma `referralCode`; wejście z `?ref=KOD` lub `?utm_*` zapisuje się w cookie na 30 dni
  (`src/proxy.ts`) i trafia do konta (`referredBy`, `signupSource`) oraz do zapytań.

## Uruchomienie lokalne

```bash
cd web
cp .env.example .env          # uzupełnij PAYLOAD_SECRET
docker compose up -d          # Postgres
pnpm install
pnpm dev                      # http://localhost:3000, panel: /admin
SEED_ADMIN_EMAIL=ty@example.com SEED_ADMIN_PASSWORD=... pnpm seed   # opcjonalnie dane demo
```

## Testy

```bash
pnpm test:int    # uprawnienia, moderacja, CRM, faktury, UTM (wymaga TEST_DATABASE_URL – baza jest czyszczona!)
pnpm test:e2e    # przepływy i responsywność: komputer, tablet, telefon (Playwright)
```

CI (`.github/workflows/web-ci.yml`) uruchamia lint, TypeScript, migracje, testy integracyjne, build i E2E przy każdym PR.

## Zmiany w bazie

W developmencie Payload sam dopasowuje schemat. Przed wdrożeniem zmian w kolekcjach:

```bash
pnpm payload migrate:create nazwa-zmiany
```

W produkcji migracje z `src/migrations` uruchamiają się automatycznie przy starcie.
Skrypty (np. `pnpm seed`) na bazie produkcyjnej uruchamiaj z `NODE_ENV=production`, inaczej Payload
oznaczy bazę jako „dev” i produkcyjny start zatrzyma się na pytaniu o migracje.

## Wdrożenie (Hostinger + Supabase)

- Aplikacja: Hostinger, Websites, Web App z repozytorium GitHub, katalog `web`, pnpm, Node 22,
  build `pnpm build`, start `pnpm start`. Każdy push na wybraną gałąź wdraża ponownie.
- Baza: Supabase Postgres. `DATABASE_URL` z Connect > Session pooler (port 5432) bez hasła, hasło w `DATABASE_PASSWORD`,
  `DATABASE_SSL_CA=supabase` (certyfikat Supabase wbudowany w kod) (weryfikacja certyfikatu Supabase).
  Migracje uruchamiają się same przy starcie.
- Pliki: Supabase Storage przez S3 (`S3_*`).
- `PAYLOAD_SECRET` można pominąć: wtedy jest wyprowadzany z `DATABASE_URL`.
- `SEED_DEMO=true` wgrywa dane demonstracyjne przy pierwszym starcie na pustej bazie.
- Konto właściciela: `OWNER_EMAIL` zakłada przy starcie konto z rolami superadmin, admin, moderator, edytor i wypisuje w logach jednorazowy link do ustawienia hasła (24 h). `OWNER_RESET=true` generuje nowy link. Bez `OWNER_EMAIL` pierwsze konto założone w `/admin` dostaje te role.
- Przejście na Vercel: te same zmienne, katalog główny `web`; nic w kodzie nie zależy od Hostingera.

## Struktura

```
src/
  access/roles.ts            role i reguły dostępu
  collections/               kolekcje (ogłoszenia, zapytania, CRM, finanse, marketing…)
  globals/                   ustawienia strony i dane firmy
  components/admin/          pulpit w panelu admina
  app/(frontend)/            strona publiczna
  app/(payload)/             panel admina i API (generowane przez Payload)
  proxy.ts                   zapis UTM i kodu polecającego
  scripts/seed.ts            dane demonstracyjne
  migrations/                migracje bazy
```
