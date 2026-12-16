import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from 'next/constants'
import path from 'path'
import { fileURLToPath } from 'url'

import { readBuildInfo } from './src/lib/buildInfo'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

/**
 * Nagłówki bezpieczeństwa dla całej strony i panelu:
 * - HSTS: przeglądarka zawsze łączy się przez HTTPS (2 lata, z subdomenami)
 * - ochrona przed osadzaniem strony w ramce na obcej stronie (clickjacking)
 * - brak zgadywania typu plików, ograniczony Referer, wyłączone niepotrzebne API przeglądarki
 * CSP bez listy skryptów (panel Payload ich potrzebuje), ale blokuje wtyczki, obcy <base>
 * i wysyłanie formularzy na obce adresy.
 */
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'" },
]

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
  experimental: {
    // Kreator sprzedaży wysyła do 6 zdjęć po max. 8 MB
    serverActions: { bodySizeLimit: '50mb' },
    proxyClientMaxBodySize: '50mb',
  },
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
}

/**
 * Wersja i czas budowania (stopka menu panelu). Liczone tylko przy budowaniu i w trybie dev;
 * `next start` nie odpytuje gita ani GitHuba, a wartości są już wkompilowane.
 */
export default async function config(phase: string) {
  if (phase === PHASE_PRODUCTION_BUILD || phase === PHASE_DEVELOPMENT_SERVER) {
    const b = await readBuildInfo()
    nextConfig.env = { MI_BUILD_TIME: b.time, MI_BUILD_SHA: b.sha, MI_BUILD_PR: b.pr, MI_BUILD_TITLE: b.title }
  }
  return withPayload(nextConfig, { devBundleServerPackages: false })
}
