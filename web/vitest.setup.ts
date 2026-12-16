// Testy integracyjne działają na osobnej bazie (TEST_DATABASE_URL), nigdy na produkcyjnej.
import 'dotenv/config'

if (!process.env.TEST_DATABASE_URL) {
  throw new Error('Set TEST_DATABASE_URL to a throwaway Postgres database before running integration tests.')
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL
