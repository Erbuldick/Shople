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
import { isValidEmail, normalizeEmail, sanitizeText } from '@/lib/security/sanitize'
import { checkPassword } from '@/lib/auth/password'

export const runtime = 'nodejs'

/**
 * POST /api/auth/register — регистрация через сервер.
 *
 * Пароль проверяется по политике здесь, а не только в браузере. Ответ на уже
 * существующий email одинаков с успешным: иначе по коду можно перебрать базу
 * зарегистрированных адресов.
 */
export async function POST(req: Request) {
  const { ip, userAgent } = requestContext(req)
  const body = await readJsonObject(req)

  if (!body) {
    return NextResponse.json({ error: 'Некорректный запрос' }, { status: 400 })
  }

  const email = normalizeEmail(body.email)
  const password = typeof body.password === 'string' ? body.password : ''
  const displayName = sanitizeText(body.displayName, { max: 60 })

  if (!isValidEmail(email)) {
    await logAuthEvent({ eventType: 'register', success: false, email, reason: 'invalid_input', ip, userAgent })
    return NextResponse.json({ error: 'Проверьте адрес почты', field: 'email' }, { status: 400 })
  }

  const policy = checkPassword(password, email)
  if (!policy.ok) {
    await logAuthEvent({ eventType: 'register', success: false, email, reason: 'invalid_input', ip, userAgent })
    return NextResponse.json(
      { error: 'Пароль слишком простой', field: 'password', issues: policy.issues },
      { status: 400 }
    )
  }

  const limit = checkRateLimit(
    'auth:register',
    { ip, email },
    { ip: { limit: 3, windowMs: 3_600_000 }, email: { limit: 3, windowMs: 3_600_000 } }
  )

  if (!limit.ok) {
    await logAuthEvent({ eventType: 'register', success: false, email, reason: 'rate_limited', ip, userAgent })
    return tooManyRequests(limit.retryAfterSec)
  }

  const captcha = await verifyCaptcha(captchaToken(body), ip)
  if (!captcha.ok) {
    await logAuthEvent({ eventType: 'register', success: false, email, reason: 'captcha_failed', ip, userAgent })
    return NextResponse.json({ error: 'Подтвердите, что вы не робот' }, { status: 403 })
  }

  const supabase = await createClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Сервис временно недоступен' }, { status: 500 })
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: displayName || email.split('@')[0] } },
  })

  if (error) {
    const exists = /already registered|already been used/i.test(error.message)

    await logAuthEvent({
      eventType: 'register',
      success: false,
      email,
      reason: exists ? 'already_registered' : 'internal',
      ip,
      userAgent,
    })

    // Существование аккаунта не подтверждаем: тот же ответ, что и при успехе
    if (exists) return NextResponse.json({ ok: true, needsEmailConfirm: true })
    return NextResponse.json({ error: 'Не удалось создать аккаунт' }, { status: 500 })
  }

  await logAuthEvent({ eventType: 'register', success: true, email, ip, userAgent })

  return NextResponse.json(
    { ok: true, needsEmailConfirm: !data.session },
    { status: 201 }
  )
}
