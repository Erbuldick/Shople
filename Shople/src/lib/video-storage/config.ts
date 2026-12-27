/**
 * Конфигурация хранилища видео.
 *
 * Видео — самый тяжёлый трафик приложения. Когда они раздавались из Supabase
 * Storage, бесплатный план выбрал квоту кэшированного трафика и проект получил
 * 402 на всех сервисах (включая Auth и базу). Поэтому видео уходят в Cloudflare
 * R2: там egress бесплатный, а Supabase остаётся для базы, Auth и картинок.
 *
 * Пять переменных ниже включают R2. Нет хотя бы одной — работаем с прежним
 * Supabase Storage: так разработка и тесты не зависят от внешнего ключа.
 */

export interface R2Config {
  accountId: string
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  /** Публичный домен без завершающего слэша. */
  publicBaseUrl: string
}

export type VideoStorageProvider = 'r2' | 'supabase'

function env(name: string): string | null {
  const value = process.env[name]
  return value && value.trim() ? value.trim() : null
}

/** Убирает завершающие слэши: дальше домен склеивается с ключом напрямую. */
export function normalizeBaseUrl(url: string): string {
  return url.replace(/\/+$/, '')
}

/** Настроен ли R2 полностью. */
export function readR2Config(): R2Config | null {
  const accountId = env('R2_ACCOUNT_ID')
  const accessKeyId = env('R2_ACCESS_KEY_ID')
  const secretAccessKey = env('R2_SECRET_ACCESS_KEY')
  const bucket = env('R2_BUCKET')
  const publicBaseUrl = env('R2_PUBLIC_BASE_URL')

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicBaseUrl) return null

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    publicBaseUrl: normalizeBaseUrl(publicBaseUrl),
  }
}

/** Какой провайдер используется сейчас. */
export function videoStorageProvider(): VideoStorageProvider {
  return readR2Config() ? 'r2' : 'supabase'
}

/** Адрес S3-совместимого API R2 для конкретного ключа. */
export function r2Endpoint(config: R2Config, key: string): string {
  const safeKey = key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')

  return `https://${config.accountId}.r2.cloudflarestorage.com/${config.bucket}/${safeKey}`
}

/** Публичный URL объекта. */
export function r2PublicUrl(config: R2Config, key: string): string {
  const safeKey = key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')

  return `${config.publicBaseUrl}/${safeKey}`
}

/**
 * Ключ объекта: `<user_id>/<timestamp>-<safe_name>`.
 *
 * Совпадает с прежним путём в Supabase Storage — благодаря этому при миграции
 * уже загруженных видео ключ переиспользуется без переименований.
 */
export function videoObjectKey(
  userId: string,
  fileName: string,
  timestamp: number = Date.now()
): string {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_')

  // Имя из одних подчёркиваний («№», «///») бесполезно — подставляем дефолт
  const usableName = /[a-zA-Z0-9]/.test(safeName) ? safeName : 'video.mp4'

  return `${userId}/${timestamp}-${usableName}`
}
