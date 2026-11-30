import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { isPublicPath } from '@/lib/public-paths'

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Публичные страницы и служебные файлы (robots, sitemap, статика) — без сессии
  if (isPublicPath(pathname)) {
    return NextResponse.next()
  }

  // Маршруты creatorstudio → редирект на /profile
  if (pathname.startsWith('/creatorstudio')) {
    return NextResponse.redirect(new URL('/profile', request.url))
  }

  // Защищённые маршруты: /profile, /creatorstudio
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  // Graceful degradation: если Supabase не настроен — пропускаем
  if (!supabaseUrl || !supabaseKey) {
    return NextResponse.next()
  }

  let supabaseResponse = NextResponse.next({ request })
  let requestCookies = request.cookies

  const supabase = createServerClient(
    supabaseUrl,
    supabaseKey,
    {
      cookies: {
        getAll() {
          return requestCookies.getAll()
        },
        setAll(cookiesToSet: { name: string; value: string; options?: any }[]) {
          cookiesToSet.forEach(({ name, value }) =>
            requestCookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // Если не авторизован — редирект на /login
  if (!user) {
    const loginUrl = new URL('/login', request.url)
    loginUrl.searchParams.set('redirect', pathname)
    return NextResponse.redirect(loginUrl)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
}
