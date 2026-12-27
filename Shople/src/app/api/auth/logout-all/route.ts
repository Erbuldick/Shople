import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { checkRateLimit, logAuthEvent, requestContext, tooManyRequests } from '@/lib/api/auth-guard'
import { checkRequestOrigin, forbiddenOrigin } from '@/lib/security/edge'

export const runtime = 'nodejs'

/**
 * POST /api/auth/logout-all — выход со всех устройств.
 *
 * Supabase не отдаёт список сессий, но `signOut({ scope: 'global' })` отзывает
 * все refresh-токены пользователя: на других устройствах сессия перестаёт
 * продлеваться и гасится при следующем запросе.
 */
export async function POST(req: Request) {
  const origin = checkRequestOrigin(req as never)
  if (!origin.ok) return forbiddenOrigin()

  const { ip, userAgent } = requestContext(req)

  const limit = checkRateLimit(
    'auth:logout-all',
    { ip },
    { ip: { limit: 10, windowMs: 60_000 } }
  )
  if (!limit.ok) return tooManyRequests(limit.retryAfterSec)

  const supabase = await createClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Сервис временно недоступен' }, { status: 500 })
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Требуется авторизация' }, { status: 401 })
  }

  const { error } = await supabase.auth.signOut({ scope: 'global' })

  await logAuthEvent({
    eventType: 'logout',
    success: !error,
    email: user.email ?? null,
    reason: error ? 'internal' : null,
    ip,
    userAgent,
  })

  if (error) {
    return NextResponse.json({ error: 'Не удалось завершить сессии' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
