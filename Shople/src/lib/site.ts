/**
 * Базовый адрес сайта — один источник для метаданных, sitemap и разметки.
 *
 * Приоритет: явный `NEXT_PUBLIC_SITE_URL` → домен деплоя → локальная разработка.
 * Слэш в конце убираем: все ссылки собираются как `${siteUrl}/path`.
 */
const FALLBACK_PROD = 'https://shople.onrender.com'
const FALLBACK_DEV = 'http://localhost:3000'

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '')
}

export function resolveSiteUrl(env: Record<string, string | undefined> = process.env): string {
  const explicit = env.NEXT_PUBLIC_SITE_URL?.trim()
  if (explicit) return stripTrailingSlash(explicit)

  const vercel = env.VERCEL_URL?.trim()
  if (vercel) return stripTrailingSlash(`https://${vercel.replace(/^https?:\/\//, '')}`)

  return env.NODE_ENV === 'production' ? FALLBACK_PROD : FALLBACK_DEV
}

/** Абсолютный URL из пути. Внешние ссылки возвращаются как есть. */
export function absoluteUrl(path: string, siteUrl: string = resolveSiteUrl()): string {
  if (/^https?:\/\//i.test(path)) return path
  return `${stripTrailingSlash(siteUrl)}/${path.replace(/^\/+/, '')}`
}

export const SITE_URL = resolveSiteUrl()
