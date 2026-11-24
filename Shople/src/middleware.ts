import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

// Middleware временно отключён — нужен после настройки Supabase Auth (Модуль 02)
// Раскомментируй после создания проекта в Supabase

export function middleware(request: NextRequest) {
  return NextResponse.next()
}

export const config = {
  matcher: ['/creatorstudio/:path*', '/api/:path*'],
}
