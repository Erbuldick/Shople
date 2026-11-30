import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextResponse, type NextRequest } from 'next/server'

export async function POST(req: NextRequest) {
  const cookieStore = await cookies()

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet: { name: string; value: string; options?: any }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Ignore errors in server components
          }
        },
      },
    }
  )

  const { error } = await supabase.auth.signOut()

  if (error) {
    return NextResponse.json({ error: 'Ошибка выхода' }, { status: 500 })
  }

  // Редирект на текущий origin (а не на хардкод localhost):
  // на проде NEXT_PUBLIC_SITE_URL может быть не задан.
  // 303 (See Other), а не дефолтный 307: выход идёт обычным POST-ом из формы,
  // а 307 сохраняет метод — браузер повторял POST на /login и получал 405.
  return NextResponse.redirect(new URL('/login', req.url), 303)
}
