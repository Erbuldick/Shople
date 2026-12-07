import type { SupabaseClient } from '@supabase/supabase-js'
import { videoStorageProvider, readR2Config, videoObjectKey, type VideoStorageProvider } from './config'
import { deleteFromR2, uploadToR2 } from './r2'

/**
 * Единая точка работы с хранилищем видео.
 *
 * Маршрут загрузки не должен знать, где лежит файл: он получает готовый
 * публичный URL и удаляет объект тем же способом, каким создал. Провайдер
 * выбирается по переменным окружения (см. `config.ts`).
 */

export interface StoredVideo {
  url: string
  key: string
  provider: VideoStorageProvider
}

/** Bucket для резервного варианта — как было до переезда на R2. */
export const SUPABASE_BUCKET = 'Videos'

export interface SaveVideoInput {
  supabase: SupabaseClient
  userId: string
  fileName: string
  body: Buffer
  contentType: string
  /** Момент для ключа объекта; в тестах задаётся явно. */
  timestamp?: number
}

/** Загружает видео выбранным провайдером и возвращает публичный URL. */
export async function saveVideo(input: SaveVideoInput): Promise<StoredVideo> {
  const key = videoObjectKey(input.userId, input.fileName, input.timestamp)
  const config = readR2Config()

  if (config) {
    const { url } = await uploadToR2(config, key, input.body, input.contentType)
    return { url, key, provider: 'r2' }
  }

  const { error } = await input.supabase.storage.from(SUPABASE_BUCKET).upload(key, input.body, {
    // Раньше стоял час: файлы неизменяемы, поэтому держим год
    cacheControl: '31536000',
    upsert: false,
    contentType: input.contentType,
  })

  if (error) throw new VideoStorageError(error.message, 'supabase')

  const { data } = input.supabase.storage.from(SUPABASE_BUCKET).getPublicUrl(key)

  if (!data?.publicUrl) throw new VideoStorageError('Не удалось получить публичный URL', 'supabase')

  return { url: data.publicUrl, key, provider: 'supabase' }
}

/** Удаляет объект тем провайдером, которым он был создан. */
export async function removeVideo(
  supabase: SupabaseClient,
  key: string,
  provider: VideoStorageProvider
): Promise<void> {
  if (provider === 'r2') {
    const config = readR2Config()
    if (!config) {
      console.warn('R2 не настроен — объект не удалён:', key)
      return
    }

    await deleteFromR2(config, key)
    return
  }

  const { error } = await supabase.storage.from(SUPABASE_BUCKET).remove([key])
  if (error) console.warn('Storage cleanup failed:', error.message)
}

export class VideoStorageError extends Error {
  readonly provider: VideoStorageProvider

  constructor(message: string, provider: VideoStorageProvider) {
    super(message)
    this.name = 'VideoStorageError'
    this.provider = provider
  }
}

/** Разобранный адрес объекта: где лежит файл и под каким ключом. */
export interface VideoObjectRef {
  provider: VideoStorageProvider
  key: string
}

const SUPABASE_PUBLIC_MARKER = `/storage/v1/object/public/${SUPABASE_BUCKET}/`

/**
 * Определяет хранилище по публичному URL из базы.
 *
 * Нужно при удалении: старые видео лежат в Supabase, новые — в R2, и запись
 * в базе не помнит, откуда она. Хост и есть ответ, отдельной колонки не нужно.
 */
export function videoObjectFromUrl(url: string | null | undefined): VideoObjectRef | null {
  if (!url) return null

  const config = readR2Config()
  if (config && url.startsWith(`${config.publicBaseUrl}/`)) {
    const raw = url.slice(config.publicBaseUrl.length + 1).split('?')[0]
    if (!raw) return null

    try {
      return { provider: 'r2', key: decodeURIComponent(raw) }
    } catch {
      return { provider: 'r2', key: raw }
    }
  }

  const index = url.indexOf(SUPABASE_PUBLIC_MARKER)
  if (index === -1) return null

  const raw = url.slice(index + SUPABASE_PUBLIC_MARKER.length).split('?')[0]
  if (!raw) return null

  try {
    return { provider: 'supabase', key: decodeURIComponent(raw) }
  } catch {
    return { provider: 'supabase', key: raw }
  }
}

export { videoStorageProvider, videoObjectKey, readR2Config }
export type { VideoStorageProvider }
