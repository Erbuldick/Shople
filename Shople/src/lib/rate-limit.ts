/**
 * Простой in-memory rate limiter (скользящее окно).
 *
 * Ограничения:
 * - не переживает рестарт процесса;
 * - не работает между несколькими инстансами.
 * Для одного инстанса на Render этого достаточно.
 * При масштабировании — вынести в БД или Redis.
 */

interface Bucket {
  hits: number[]
}

const buckets = new Map<string, Bucket>()

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  retryAfterSec: number
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now()
  const bucket = buckets.get(key) ?? { hits: [] }

  // Отбрасываем старые отметки
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs)

  if (bucket.hits.length >= limit) {
    const oldest = bucket.hits[0]
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000))
    buckets.set(key, bucket)
    return { allowed: false, remaining: 0, retryAfterSec }
  }

  bucket.hits.push(now)
  buckets.set(key, bucket)

  // Периодическая уборка, чтобы Map не рос бесконечно
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) {
      if (b.hits.every((t) => now - t >= windowMs)) buckets.delete(k)
    }
  }

  return { allowed: true, remaining: limit - bucket.hits.length, retryAfterSec: 0 }
}

/** Для тестов */
export function resetRateLimits() {
  buckets.clear()
}
