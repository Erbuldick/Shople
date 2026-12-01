import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { rateLimit, type RateLimitResult } from '@/lib/rate-limit'
import { clientIp, clientUserAgent, hashEmail, toInet } from '@/lib/security/request'

/**
 * Общая обвязка auth-маршрутов: запись в журнал, лимиты, токен из тела.
 *
 * Вход/регистрация идут **через наш сервер**, а не напрямую из браузера: только
 * так можно применить лимиты по IP, проверить CAPTCHA и записать попытку
 * в `auth_events` (таблица недоступна на запись напрямую).
 */

export type AuthEventType = 'login' | 'register' | 'reset' | 'logout'
export type AuthFailReason =
  | 'invalid_input'
  | 'bad_credentials'
  | 'email_not_confirmed'
  | 'rate_limited'
  | 'captcha_failed'
  | 'already_registered'
  | 'internal'

/** Запись в журнал: ошибка записи не должна ломать сам вход. */
export async function logAuthEvent(input: {
  eventType: AuthEventType
  success: boolean
  email?: string | null
  reason?: AuthFailReason | null
  ip?: string | null
  userAgent?: string | null
}): Promise<void> {
  try {
    const supabase = await createClient()
    if (!supabase) return

    await supabase.rpc('log_auth_event', {
      p_event_type: input.eventType,
      p_success: input.success,
      p_email_hash: input.email ? hashEmail(input.email) : null,
      p_reason: input.reason ?? null,
      p_ip: toInet(input.ip ?? null),
      p_user_agent: input.userAgent ?? null,
    })
  } catch (error) {
    console.warn('auth event log failed:', error instanceof Error ? error.message : error)
  }
}

/** Контекст запроса: IP и User-Agent (только из заголовков). */
export function requestContext(req: Request): { ip: string | null; userAgent: string | null } {
  const asNext = req as unknown as Parameters<typeof clientIp>[0]
  return { ip: clientIp(asNext), userAgent: clientUserAgent(asNext) }
}

/**
 * Лимит попыток. Ключ включает маршрут и измерение (IP или хэш email),
 * чтобы лимиты не пересекались между собой.
 */
export function checkRateLimit(
  route: string,
  dimensions: { ip?: string | null; email?: string | null },
  rules: { ip: { limit: number; windowMs: number }; email?: { limit: number; windowMs: number } }
): { ok: true } | { ok: false; retryAfterSec: number } {
  const checks: Array<{ key: string; result: RateLimitResult }> = []

  checks.push({
    key: `${route}:ip:${dimensions.ip ?? 'unknown'}`,
    result: rateLimit(`${route}:ip:${dimensions.ip ?? 'unknown'}`, rules.ip.limit, rules.ip.windowMs),
  })

  if (rules.email && dimensions.email) {
    const key = `${route}:email:${hashEmail(dimensions.email)}`
    checks.push({ key, result: rateLimit(key, rules.email.limit, rules.email.windowMs) })
  }

  const blocked = checks.find((check) => !check.result.allowed)
  if (blocked) return { ok: false, retryAfterSec: blocked.result.retryAfterSec }

  return { ok: true }
}

/** Единый формат лимита: код, Retry-After и текст. */
export function tooManyRequests(retryAfterSec: number) {
  return NextResponse.json(
    {
      error: `Слишком много попыток. Повторите через ${retryAfterSec} сек.`,
      retryAfter: retryAfterSec,
    },
    { status: 429, headers: { 'Retry-After': String(retryAfterSec) } }
  )
}

/** Безопасный разбор JSON-тела: мусор не должен ронять маршрут. */
export async function readJsonObject(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const data = await req.json()
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null
    return data as Record<string, unknown>
  } catch {
    return null
  }
}

/** Токен капчи из тела (может отсутствовать, если капча выключена). */
export function captchaToken(body: Record<string, unknown>): string | null {
  const value = body.captchaToken
  return typeof value === 'string' && value.length > 0 && value.length <= 2048 ? value : null
}
