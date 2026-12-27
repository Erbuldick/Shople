import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  captchaToken,
  checkRateLimit,
  logAuthEvent,
  readJsonObject,
  requestContext,
  tooManyRequests,
} from '@/lib/api/auth-guard'
import { verifyCaptcha } from '@/lib/security/captcha'
import { isValidEmail, normalizeEmail } from '@/lib/security/sanitize'
import { resolveSiteUrl } from '@/lib/site'

export const runtime = 'nodejs'

/**
 * POST /api/auth/reset — запрос письма для сброса пароля.
 *
 * Ответ всегда `200`, даже если адреса нет в базе: иначе форма превращается
 * в способ проверять, кто у нас зарегистрирован.
 */
export async function POST(req: Request) {
  const { ip, userAgent } = requestContext(req)
  const body = await readJsonObject(req)

  if (!body) {
    return NextResponse.json({ error: 'Некорректный запрос' }, { status: 400 })
  }

  const email = normalizeEmail(body.email)

  if (!isValidEmail(email)) {
    await logAuthEvent({ eventType: 'reset', success: false, email, reason: 'invalid_input', ip, userAgent })
    return NextResponse.json({ error: 'Проверьте адрес почты', field: 'email' }, { status: 400 })
  }

  const limit = checkRateLimit(
    'auth:reset',
    { ip, email },
    { ip: { limit: 3, windowMs: 3_600_000 }, email: { limit: 3, windowMs: 3_600_000 } }
  )

  if (!limit.ok) {
    await logAuthEvent({ eventType: 'reset', success: false, email, reason: 'rate_limited', ip, userAgent })
    return tooManyRequests(limit.retryAfterSec)
  }

  const captcha = await verifyCaptcha(captchaToken(body), ip)
  if (!captcha.ok) {
    await logAuthEvent({ eventType: 'reset', success: false, email, reason: 'captcha_failed', ip, userAgent })
    return NextResponse.json({ error: 'Подтвердите, что вы не робот' }, { status: 403 })
  }

  const supabase = await createClient()
  if (!supabase) {
    // Не раскрываем внутреннюю проблему: для формы это «письмо отправлено»
    return NextResponse.json({ ok: true })
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${resolveSiteUrl()}/auth/reset`,
  })

  // Ошибку (в том числе «адреса нет») не показываем: это утечка
  await logAuthEvent({
    eventType: 'reset',
    success: !error,
    email,
    reason: error ? 'internal' : null,
    ip,
    userAgent,
  })

  return NextResponse.json({ ok: true })
}
