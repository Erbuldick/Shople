import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { isPublicPath } from '@/lib/public-paths'
import { isDemoMode } from '@/lib/demo/mode'
import {
  applySecurityHeaders,
  checkRequestOrigin,
  forbiddenOrigin,
  generateNonce,
} from '@/lib/security/edge'

/**
 * Middleware: сессия, редиректы и заголовки безопасности.
 *
 * CSP с nonce ставится здесь, а не в `next.config.js`: nonce уникален для
 * каждого ответа, статический заголовок так не умеет. Проверка Origin тоже
 * здесь — она должна срабатывать на всех API-маршрутах, а не в каждом роуте.
 *
 * Порядок важен: сначала отклоняем чужой Origin, потом всё остальное, иначе
 * межсайтовый POST успевал бы дойти до обработчика.
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const nonce = generateNonce()

  // CSRF: мутирующий запрос с чужим Origin не пускаем дальше
  const origin = checkRequestOrigin(request)
  if (!origin.ok) {
    console.warn('Blocked cross-origin request:', origin.reason, pathname)
    return applySecurityHeaders(forbiddenOrigin(), nonce)
  }

  // Демо-режим: сессии нет и не будет — пускаем без входа.
  // Флаг включается переменной SHOPLE_DEMO=1 / NEXT_PUBLIC_SHOPLE_DEMO=1.
  if (isDemoMode()) {
    return applySecurityHeaders(prepareWithNonce(request, nonce), nonce)
  }

  // Маршруты creatorstudio → редирект на /profile
  if (pathname.startsWith('/creatorstudio')) {
    return applySecurityHeaders(NextResponse.redirect(new URL('/profile', request.url)), nonce)
  }

  // Защищённые маршруты требуют сессию; публичные пропускаем сразу
  if (isPublicPath(pathname)) {
    return applySecurityHeaders(prepareWithNonce(request, nonce), nonce)
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  // Graceful degradation: если Supabase не настроен — пропускаем
  if (!supabaseUrl || !supabaseKey) {
    return applySecurityHeaders(prepareWithNonce(request, nonce), nonce)
  }

  // nonce должен быть виден серверным компонентам этого запроса
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)

  let supabaseResponse = NextResponse.next({ request: { headers: requestHeaders } })
  let requestCookies = request.cookies

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return requestCookies.getAll()
      },
      setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
        cookiesToSet.forEach(({ name, value }) => requestCookies.set(name, value))
        supabaseResponse = NextResponse.next({ request: { headers: requestHeaders } })
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, {
            ...options,
            // Явно закрепляем SameSite: cookie сессии не должна уходить с
            // межсайтовыми запросами. Supabase по умолчанию ставит Lax —
            // фиксируем это поведение, не полагаясь на библиотеку.
            sameSite: 'lax',
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
          })
        )
      },
    },
  })

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('redirect', pathname)
    return applySecurityHeaders(NextResponse.redirect(loginUrl), nonce)
  }

  return applySecurityHeaders(supabaseResponse, nonce)
}

/** Пропускает запрос, добавив nonce в заголовки (для публичных путей). */
function prepareWithNonce(request: NextRequest, nonce: string): NextResponse {
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  return NextResponse.next({ request: { headers: requestHeaders } })
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
