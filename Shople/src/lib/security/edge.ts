import { NextResponse, type NextRequest } from 'next/server'
import { buildCsp, generateNonce, STATIC_SECURITY_HEADERS } from '@/lib/security/csp'

/**
 * Проверка источника и заголовки безопасности на каждый ответ.
 *
 * Вынесено отдельным модулем: middleware занят сессией и редиректами, а эти
 * заголовки нужны **всем** ответам, включая публичные страницы и ошибки.
 */

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

function allowedOrigins(req: NextRequest): string[] {
  const list: string[] = []

  try {
    list.push(new URL(req.url).origin)
  } catch {
    /* относительный url в тестах */
  }

  for (const raw of [process.env.NEXT_PUBLIC_SITE_URL, process.env.RENDER_EXTERNAL_URL]) {
    if (!raw) continue
    try {
      list.push(new URL(raw).origin)
    } catch {
      /* некорректный env игнорируем */
    }
  }

  if (process.env.NODE_ENV !== 'production') {
    list.push('http://localhost:3000', 'http://localhost:3100', 'http://127.0.0.1:3000')
  }

  return Array.from(new Set(list.filter(Boolean)))
}

export interface OriginCheck {
  ok: boolean
  reason?: 'bad_origin' | 'cross_site'
}

/**
 * Проверка происхождения мутирующего запроса.
 *
 * Браузер сам добавляет `Origin` к POST/PUT/PATCH/DELETE, поэтому «Origin не
 * наш» — достаточный признак чужого сайта. Запросы без `Origin` (curl,
 * серверные вызовы) пропускаем: cookie сессии там сами по себе не уедут.
 */
export function checkRequestOrigin(req: NextRequest): OriginCheck {
  if (SAFE_METHODS.has(req.method.toUpperCase())) return { ok: true }

  const fetchSite = req.headers.get('sec-fetch-site')
  if (fetchSite && !['same-origin', 'same-site', 'none'].includes(fetchSite)) {
    return { ok: false, reason: 'cross_site' }
  }

  const origin = req.headers.get('origin')
  if (!origin) return { ok: true }

  return allowedOrigins(req).includes(origin)
    ? { ok: true }
    : { ok: false, reason: 'bad_origin' }
}

/** Применяет CSP и статические заголовки к ответу. */
export function applySecurityHeaders(response: NextResponse, nonce: string): NextResponse {
  response.headers.set('Content-Security-Policy', buildCsp({ nonce }))

  for (const header of STATIC_SECURITY_HEADERS) {
    response.headers.set(header.key, header.value)
  }

  // Next читает nonce из этого заголовка запроса и подставляет в свои скрипты
  response.headers.set('x-nonce', nonce)

  return response
}

/** Готовит запрос: кладёт nonce в заголовки, чтобы Next его подхватил. */
export function prepareRequest(req: NextRequest, nonce: string): NextResponse {
  const requestHeaders = new Headers(req.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('Content-Security-Policy', buildCsp({ nonce }))

  return NextResponse.next({ request: { headers: requestHeaders } })
}

/** Ответ на отклонённый межсайтовый запрос. */
export function forbiddenOrigin(): NextResponse {
  return NextResponse.json(
    { error: 'Запрос отклонён: недопустимый источник' },
    { status: 403 }
  )
}

export { generateNonce }
