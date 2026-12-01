import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'

/**
 * IP клиента из заголовков прокси.
 *
 * Render и Cloudflare кладут адрес в `x-forwarded-for` (первый элемент) или
 * `cf-connecting-ip`. Берём только заголовки, но никогда — тело запроса:
 * иначе клиент сам себе «назначит» IP и обойдёт лимиты.
 */
export function clientIp(req: NextRequest): string | null {
  const cf = req.headers.get('cf-connecting-ip')
  if (cf) return cf.trim()

  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }

  const real = req.headers.get('x-real-ip')
  if (real) return real.trim()

  return null
}

/**
 * Хэш email для журнала: позволяет считать лимиты по аккаунту и находить
 * повторы, но не хранит адрес в открытом виде.
 */
export function hashEmail(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex')
}

/** Обрезанный User-Agent — для журнала и карточки «устройство». */
export function clientUserAgent(req: NextRequest): string | null {
  const ua = req.headers.get('user-agent')
  if (!ua) return null
  return ua.slice(0, 300)
}

/** IP в виде, пригодном для колонки inet (иначе Postgres отвергнет). */
export function toInet(value: string | null): string | null {
  if (!value) return null
  // IPv6 в скобках и с портом (например, [::1]:1234) — срезаем
  const host = value.replace(/^\[|\](:\d+)?$/g, '').split(':')[0]
  if (!host) return null
  return /^[0-9a-fA-F:.]{3,45}$/.test(value) ? value : host
}
