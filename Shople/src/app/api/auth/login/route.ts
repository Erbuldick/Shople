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

export const runtime = 'nodejs'

/**
 * POST /api/auth/login — вход через наш сервер.
 *
 * Браузер больше не общается с Supabase Auth напрямую: только так работают
 * лимиты по IP, CAPTCHA и журнал попыток. Ошибки намеренно общие: «неверный
 * email или пароль» не должно превращаться в подсказку, существует ли аккаунт.
 */
export async function POST(req: Request) {
  const { ip, userAgent } = requestContext(req)
  const body = await readJsonObject(req)

  if (!body) {
    return NextResponse.json({ error: 'Некорректный запрос' }, { status: 400 })
  }

  const email = normalizeEmail(body.email)
  const password = typeof body.password === 'string' ? body.password : ''

  if (!isValidEmail(email) || !password || password.length > 200) {
    await logAuthEvent({ eventType: 'login', success: false, email, reason: 'invalid_input', ip, userAgent })
    return NextResponse.json(
      { error: 'Проверьте email и пароль', field: 'email' },
      { status: 400 }
    )
  }

  const limit = checkRateLimit(
    'auth:login',
    { ip, email },
    { ip: { limit: 5, windowMs: 60_000 }, email: { limit: 10, windowMs: 3_600_000 } }
  )

  if (!limit.ok) {
    await logAuthEvent({ eventType: 'login', success: false, email, reason: 'rate_limited', ip, userAgent })
    return tooManyRequests(limit.retryAfterSec)
  }

  const captcha = await verifyCaptcha(captchaToken(body), ip)
  if (!captcha.ok) {
    await logAuthEvent({ eventType: 'login', success: false, email, reason: 'captcha_failed', ip, userAgent })
    return NextResponse.json({ error: 'Подтвердите, что вы не робот' }, { status: 403 })
  }

  const supabase = await createClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Сервис временно недоступен' }, { status: 500 })
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    const notConfirmed = /email not confirmed/i.test(error.message)
    await logAuthEvent({
      eventType: 'login',
      success: false,
      email,
      reason: notConfirmed ? 'email_not_confirmed' : 'bad_credentials',
      ip,
      userAgent,
    })

    return NextResponse.json(
      {
        error: notConfirmed
          ? 'Email не подтверждён. Проверьте почту и перейдите по ссылке из письма.'
          : 'Неверный email или пароль',
        code: notConfirmed ? 'email_not_confirmed' : 'bad_credentials',
      },
      { status: 401 }
    )
  }

  await logAuthEvent({ eventType: 'login', success: true, email, ip, userAgent })

  return NextResponse.json({ ok: true })
}
