/** @type {import('next').NextConfig} */

// Хост Supabase Storage берём из env, чтобы next/image не блокировал
// аватары и превью, загруженные в bucket.
function supabaseHostname() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!url) return null
  try {
    return new URL(url).hostname
  } catch {
    return null
  }
}

const supabaseHost = supabaseHostname()

const isProd = process.env.NODE_ENV === 'production'

// Заголовки безопасности, которые не зависят от запроса.
// CSP здесь больше не задаётся: она требует nonce на каждый ответ и живёт
// в middleware (src/lib/security/csp.ts + src/middleware.ts). Раньше статическая
// политика разрешала script-src 'unsafe-inline', то есть любой внедрённый
// инлайн-скрипт выполнялся.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  },
  ...(isProd
    ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
    : []),
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Отдельная папка сборки для e2e (NEXT_DIST_DIR): раньше `npm run dev`
  // и Playwright-сервер на другом порту писали в один `.next`, и смешанные
  // артефакты давали `ENOENT … .next/server/pages/_document.js` во время работы.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Убирает предупреждение «multiple lockfiles» (в проекте есть и proxy/)
  outputFileTracingRoot: __dirname,
  // Компактная сборка: быстрее старт контейнера на Render
  output: 'standalone',
  poweredByHeader: false,
  compress: true,
  reactStrictMode: true,
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com', pathname: '/**' },
      { protocol: 'https', hostname: 'via.placeholder.com', pathname: '/**' },
      ...(supabaseHost
        ? [{ protocol: 'https', hostname: supabaseHost, pathname: '/**' }]
        : []),
    ],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
    ]
  },
}

module.exports = nextConfig
