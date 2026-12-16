import { sql } from '@payloadcms/db-postgres'
import type { Payload, Where } from 'payload'

import { STAFF_ROLES } from '../access/roles'

/**
 * Statystyki do panelu (strona /admin/statystyki i widżet pulpitu).
 * Liczone jednym zapytaniem SQL na serię, dzień po dniu w strefie Europe/Warsaw.
 */
export const STATS_TZ = 'Europe/Warsaw'
export const STATS_RANGES = [7, 30, 90] as const
export type StatsRange = (typeof STATS_RANGES)[number]

export type SeriesKey = 'logins' | 'activeUsers' | 'failed' | 'registrations' | 'listings' | 'leads' | 'messages'
export type Series = { key: SeriesKey; label: string; hint: string; total: number; previous: number; days: { day: string; value: number }[] }

type Row = Record<string, unknown>

// Drizzle z adaptera Postgres; typ celowo luźny, żeby nie zależeć od wewnętrznych typów
type Executor = { execute: (q: unknown) => Promise<{ rows: Row[] }> }
const db = (payload: Payload) => (payload.db as unknown as { drizzle: Executor }).drizzle

const staffList = sql.join(
  STAFF_ROLES.map((r) => sql`${r}`),
  sql`, `,
)

/** Zapytanie zwracające (ts) dla każdej serii; liczba = wiersze, chyba że podano „distinct”. */
const SOURCES: Record<SeriesKey, { label: string; hint: string; from: ReturnType<typeof sql>; distinct?: ReturnType<typeof sql> }> = {
  logins: {
    label: 'Logowania',
    hint: 'Udane logowania (panel i strona)',
    from: sql`SELECT created_at AS ts, user_id AS k FROM login_events WHERE outcome = 'success'`,
  },
  activeUsers: {
    label: 'Aktywne konta',
    hint: 'Różne konta, które się zalogowały',
    from: sql`SELECT created_at AS ts, user_id AS k FROM login_events WHERE outcome = 'success' AND user_id IS NOT NULL`,
    distinct: sql`k`,
  },
  failed: {
    label: 'Nieudane próby',
    hint: 'Złe hasło, nieznany e-mail, blokada, zły kod 2FA',
    from: sql`SELECT created_at AS ts, NULL::int AS k FROM login_events WHERE outcome IN ('failed', 'unknown_email', 'locked', 'twofa_failed')`,
  },
  registrations: {
    label: 'Rejestracje',
    hint: 'Nowe konta klientów (bez zespołu)',
    from: sql`SELECT u.created_at AS ts, u.id AS k FROM users u WHERE NOT EXISTS (SELECT 1 FROM users_roles r WHERE r.parent_id = u.id AND r.value::text IN (${staffList}))`,
  },
  listings: {
    label: 'Nowe ogłoszenia',
    hint: 'Ogłoszenia dodane w tym czasie',
    from: sql`SELECT created_at AS ts, id AS k FROM listings`,
  },
  leads: {
    label: 'Zapytania i leady',
    hint: 'Zapytania o oferty i wyniki kalkulatora kupującego',
    from: sql`SELECT created_at AS ts, id AS k FROM inquiries UNION ALL SELECT created_at AS ts, id AS k FROM buyer_leads`,
  },
  messages: {
    label: 'Wiadomości',
    hint: 'Wiadomości w komunikatorze',
    from: sql`SELECT created_at AS ts, id AS k FROM messages`,
  },
}

export const SERIES_KEYS = Object.keys(SOURCES) as SeriesKey[]

async function series(payload: Payload, key: SeriesKey, days: number): Promise<Series> {
  const src = SOURCES[key]
  const count = src.distinct ? sql`COUNT(DISTINCT s.${src.distinct})` : sql`COUNT(s.ts)`
  const totalCount = src.distinct ? sql`COUNT(DISTINCT ${src.distinct})` : sql`COUNT(*)`
  const daily = await db(payload).execute(sql`
    WITH d AS (
      SELECT generate_series(
        (now() AT TIME ZONE ${STATS_TZ})::date - (${days}::int - 1),
        (now() AT TIME ZONE ${STATS_TZ})::date,
        interval '1 day'
      )::date AS day
    ),
    s AS (${src.from})
    SELECT to_char(d.day, 'YYYY-MM-DD') AS day, ${count}::int AS value
    FROM d LEFT JOIN s ON (s.ts AT TIME ZONE ${STATS_TZ})::date = d.day
    GROUP BY d.day ORDER BY d.day
  `)
  // Suma za cały okres i za okres poprzedni (do porównania); dla „aktywnych kont” liczymy unikalne
  const totals = await db(payload).execute(sql`
    WITH s AS (${src.from}),
    b AS (SELECT ((now() AT TIME ZONE ${STATS_TZ})::date - (${days}::int - 1)) AS start)
    SELECT
      (SELECT ${totalCount} FROM s, b WHERE (s.ts AT TIME ZONE ${STATS_TZ})::date >= b.start)::int AS total,
      (SELECT ${totalCount} FROM s, b WHERE (s.ts AT TIME ZONE ${STATS_TZ})::date >= b.start - ${days}::int AND (s.ts AT TIME ZONE ${STATS_TZ})::date < b.start)::int AS previous
  `)
  const t = totals.rows[0] ?? {}
  return {
    key,
    label: src.label,
    hint: src.hint,
    total: Number(t.total ?? 0),
    previous: Number(t.previous ?? 0),
    days: daily.rows.map((r) => ({ day: String(r.day), value: Number(r.value ?? 0) })),
  }
}

export async function loadStats(payload: Payload, days: StatsRange, keys: SeriesKey[] = SERIES_KEYS): Promise<Series[]> {
  return Promise.all(keys.map((k) => series(payload, k, days)))
}

export const parseRange = (v: unknown): StatsRange => {
  const n = Number(Array.isArray(v) ? v[0] : v)
  return (STATS_RANGES as readonly number[]).includes(n) ? (n as StatsRange) : 30
}

/** Logowania z ostatnich godzin: udane, nieudane i z nowego urządzenia (widżet pulpitu). */
export async function loginSummary(payload: Payload, hours = 24): Promise<{ ok: number; failed: number; fresh: number }> {
  const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
  const count = (outcome: string[], extra: Where = {}) =>
    payload
      .count({ collection: 'login-events', overrideAccess: true, where: { and: [{ createdAt: { greater_than: since } }, { outcome: { in: outcome } }, extra] } })
      .then((r) => r.totalDocs)
  const [ok, failed, fresh] = await Promise.all([
    count(['success']),
    count(['failed', 'unknown_email', 'locked', 'twofa_failed']),
    count(['success'], { newDevice: { equals: true } }),
  ])
  return { ok, failed, fresh }
}
