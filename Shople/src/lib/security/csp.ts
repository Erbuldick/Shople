/**
 * Content-Security-Policy с nonce.
 *
 * Раньше политика лежала статикой в `next.config.js` и разрешала
 * `script-src 'unsafe-inline'` — то есть любой внедрённый инлайн-скрипт
 * выполнялся. Теперь на каждый документ выдаётся одноразовый nonce, а
 * `'unsafe-inline'` из `script-src` убран: Next подставляет nonce в свои
 * скрипты сам, прочие инлайн-скрипты браузер заблокирует.
 *
 * `style-src` оставлен с `'unsafe-inline'`: Tailwind и Next вставляют стили
 * инлайном, а стили — не вектор исполнения кода. Это осознанный компромисс.
 */

const isProd = process.env.NODE_ENV === 'production'

/** 16 случайных байт в base64 — значение nonce для одного ответа. */
export function generateNonce(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)

  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)

  return btoa(binary)
}

export interface CspOptions {
  nonce: string
  /** Дополнительные источники connect-src (например, локальный dev-сервер). */
  devExtras?: boolean
}

/** Собирает значение заголовка CSP для одного ответа. */
export function buildCsp({ nonce, devExtras = !isProd }: CspOptions): string {
  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    // Next подгружает чанки динамически; strict-dynamic разрешает их только
    // скриптам, загруженным доверенным (с nonce) скриптом
    ...(devExtras ? ["'unsafe-eval'"] : []),
  ]

  const connectSrc = [
    "'self'",
    'https://*.supabase.co',
    'wss://*.supabase.co',
    // Turnstile проверяет токен на своём домене из браузера
    'https://challenges.cloudflare.com',
    ...(devExtras ? ['ws://localhost:*', 'http://localhost:*'] : []),
  ]

  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
    'object-src': ["'none'"],
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'media-src': ["'self'", 'https:', 'blob:'],
    'font-src': ["'self'", 'data:'],
    'style-src': ["'self'", "'unsafe-inline'"],
    'script-src': scriptSrc,
    'connect-src': connectSrc,
    // Виджет Turnstile живёт в iframe Cloudflare
    'frame-src': ["'self'", 'https://challenges.cloudflare.com'],
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
  }

  return Object.entries(directives)
    .map(([directive, values]) => `${directive} ${values.join(' ')}`)
    .join('; ')
}

/** Заголовки, которые не зависят от nonce. */
export const STATIC_SECURITY_HEADERS: Array<{ key: string; value: string }> = [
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
