/**
 * Cloudflare Turnstile — проверка «я не робот».
 *
 * Ключи необязательны: без `TURNSTILE_SECRET_KEY` проверка пропускается, иначе
 * локальная разработка, тесты и CI требовали бы интернет и реальную капчу.
 * В продакшене отсутствие ключа — повод увидеть предупреждение в логе.
 */

import { TURNSTILE_SCRIPT_URL } from './turnstile'

export { TURNSTILE_SCRIPT_URL }

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

/** Включена ли капча: и секрет на сервере, и site key у клиента. */
export function isCaptchaEnabled(): boolean {
  // На сервере читаем env в момент вызова: константа из turnstile.ts
  // вычисляется при импорте и в тестах оказывается устаревшей
  return Boolean(process.env.TURNSTILE_SECRET_KEY && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY)
}

export interface CaptchaResult {
  ok: boolean
  /** Причина отказа — для журнала, не для пользователя. */
  reason?: string
}

/**
 * Проверяет токен капчи. Без настроенного секрета — пропускает.
 *
 * Сетевой сбой трактуем как отказ: «не смогли проверить» не равно «проверка
 * пройдена», иначе капча обходится простым обрывом соединения к Cloudflare.
 */
export async function verifyCaptcha(
  token: string | null | undefined,
  remoteIp?: string | null
): Promise<CaptchaResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY

  if (!secret) {
    warnOnce()
    return { ok: true }
  }

  if (!token || typeof token !== 'string' || token.length > 2048) {
    return { ok: false, reason: 'missing_token' }
  }

  try {
    const body = new URLSearchParams({ secret, response: token })
    if (remoteIp) body.set('remoteip', remoteIp)

    const res = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(5000),
    })

    if (!res.ok) return { ok: false, reason: `http_${res.status}` }

    const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[] }

    if (data.success) return { ok: true }

    return { ok: false, reason: (data['error-codes'] ?? []).join(',') || 'rejected' }
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? `network:${error.name}` : 'network',
    }
  }
}

let warned = false

function warnOnce() {
  if (warned) return
  warned = true
  console.warn('Turnstile не настроен (TURNSTILE_SECRET_KEY) — CAPTCHA пропускается')
}

/** Для тестов. */
export function resetCaptchaWarning() {
  warned = false
}
