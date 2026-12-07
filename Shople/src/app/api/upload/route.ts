import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import {
  detectMarketplace,
  extractProductId,
  isPlausibleProductId,
  type Marketplace,
} from '@/lib/marketplace'
import { ensureProduct, limitProductsPerMarketplace } from '@/lib/api/products'
import { isKnownCategory } from '@/lib/categories'
import { isAllowedProductUrl } from '@/lib/url-guard'
import { logAndSanitize, publicError } from '@/lib/sanitize-error'
import { rateLimit } from '@/lib/rate-limit'
import {
  isEmptyProductOverride,
  parseProductOverride,
  type ProductOverrideInput,
} from '@/lib/product-input'
import {
  MAX_VIDEO_SIZE_BYTES,
  MAX_VIDEO_SIZE_MB,
} from '@/lib/constants'
import {
  isAllowedPosterSize,
  isAllowedPosterType,
  posterFileName,
} from '@/lib/poster'
import {
  removeVideo,
  saveVideo,
  SUPABASE_BUCKET,
  VideoStorageError,
  type VideoStorageProvider,
} from '@/lib/video-storage'

export const runtime = 'nodejs'
export const maxDuration = 60

// Бакет нужен только для обложек: сами видео уходят в R2 (см. lib/video-storage)
const STORAGE_BUCKET = 'Videos'
const UPLOAD_LIMIT = 10 // загрузок
const UPLOAD_WINDOW_MS = 60 * 60 * 1000 // в час

const ALLOWED_MIME = [
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-matroska',
  'video/avi',
  'video/x-msvideo',
]

const VIDEO_EXTENSIONS = /\.(mp4|mov|webm|mkv|avi)$/i

export async function POST(req: NextRequest) {
  try {
    // --- Авторизация и лимит ДО чтения тела ---
    // `req.formData()` буферизует весь multipart в память. Пока проверки
    // стояли после него, анонимный клиент мог заливать тела любого размера
    // без авторизации и без троттлинга.
    const supabase = await createClient()
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase не настроен' }, { status: 500 })
    }

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: publicError('unauthorized') }, { status: 401 })
    }

    const limit = rateLimit(`upload:${user.id}`, UPLOAD_LIMIT, UPLOAD_WINDOW_MS)
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Слишком много загрузок. Попробуйте через ${Math.ceil(limit.retryAfterSec / 60)} мин. (лимит: ${UPLOAD_LIMIT} в час)`,
        },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } }
      )
    }

    // Грубая проверка по заголовку: не читаем заведомо огромное тело
    const contentLength = Number(req.headers.get('content-length') ?? '0')
    if (Number.isFinite(contentLength) && contentLength > MAX_VIDEO_SIZE_BYTES + 1024 * 1024) {
      return NextResponse.json(
        { error: `Файл слишком большой. Максимум ${MAX_VIDEO_SIZE_MB} МБ.` },
        { status: 413 }
      )
    }

    const formData = await req.formData()

    const file = formData.get('video') as File | null
    const rawTitle = (formData.get('title') as string | null)?.trim()
    const description = (formData.get('description') as string | null)?.trim() || null
    const categoryRaw = (formData.get('category') as string | null)?.trim() || null
    const category = categoryRaw && isKnownCategory(categoryRaw) ? categoryRaw : null

    // --- Валидация входа ---
    if (!file) {
      return NextResponse.json({ error: 'Не приложен файл видео' }, { status: 400 })
    }

    if (!rawTitle && !description) {
      return NextResponse.json(
        { error: 'Добавьте описание видео' },
        { status: 400 }
      )
    }

    // Название видео больше не вводится в форме:
    // берём из описания (первые 100 символов) либо дефолт
    const title = (rawTitle || description || 'Видео').slice(0, 100)

    if (description && description.length > 2000) {
      return NextResponse.json(
        { error: 'Описание длиннее 2000 символов' },
        { status: 400 }
      )
    }

    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      const mb = (file.size / 1024 / 1024).toFixed(0)
      return NextResponse.json(
        { error: `Файл слишком большой: ${mb} МБ. Максимум ${MAX_VIDEO_SIZE_MB} МБ.` },
        { status: 413 }
      )
    }

    // Тип может приходить пустым (некоторые ОС не заполняют его для drag&drop) —
    // тогда смотрим на расширение, а не пропускаем всё подряд.
    const hasAllowedMime = ALLOWED_MIME.includes(file.type)
    const hasVideoExtension = VIDEO_EXTENSIONS.test(file.name)
    if (!hasAllowedMime && !(file.type === '' && hasVideoExtension)) {
      return NextResponse.json(
        { error: `Неподдерживаемый формат: ${file.type || file.name}` },
        { status: 400 }
      )
    }

    // --- Загрузка файла: ключ всегда <user_id>/<file> ---
    // Провайдер выбирается по env: R2 (видео вне квоты Supabase) или прежний
    // Supabase Storage, если ключей R2 нет.
    const fileBuffer = Buffer.from(await file.arrayBuffer())

    let stored: { url: string; key: string; provider: VideoStorageProvider }
    try {
      stored = await saveVideo({
        supabase,
        userId: user.id,
        fileName: file.name,
        body: fileBuffer,
        contentType: file.type || 'video/mp4',
      })
    } catch (error) {
      logAndSanitize(error, 'internal', 'upload-storage')
      const message =
        error instanceof VideoStorageError && error.message.includes('Bucket not found')
          ? `Storage bucket «${SUPABASE_BUCKET}» не найден — создайте его в Supabase → Storage`
          : publicError('internal')
      return NextResponse.json({ error: message }, { status: 500 })
    }

    const { url: videoUrl, key: storagePath, provider } = stored

    // --- Обложка (кадр из видео, снят в браузере) ---
    // Необязательна: не прошла проверку — загрузка продолжается без неё.
    const { posterUrl, posterPath } = await uploadPoster(supabase, user.id, formData.get('poster'))

    // --- Создаём запись видео (возвращаем реальный id) ---
    const { data: videoRow, error: videoError } = await supabase
      .from('videos')
      .insert({
        creator_id: user.id,
        title,
        description,
        category,
        hls_url: videoUrl,
        thumbnail_url: posterUrl,
        status: 'draft',
      })
      .select('id, title, status, hls_url, category')
      .single()

    if (videoError || !videoRow) {
      logAndSanitize(videoError, 'internal', 'upload-video')
      // Файл уже загружен — без этого он остаётся сиротой и занимает место.
      // Видео удаляем тем провайдером, которым загрузили; обложка всегда в Storage.
      await removeVideoSafely(supabase, storagePath, provider)
      if (posterPath) await removeStorageObject(supabase, posterPath)
      return NextResponse.json(
        { error: publicError('internal') },
        { status: 500 }
      )
    }

    // --- Товары + связи с видео (до 5; ошибки не блокируют загрузку) ---
    // Индекс сохраняем: он же ключ для необязательных данных товара,
    // присланных отдельным массивом.
    const rawProductEntries = formData
      .getAll('productUrl')
      .map((value, index) => ({ index, url: String(value ?? '').trim() }))
      .filter((entry) => entry.url.length > 0)

    // Ссылки не с доменов маркетплейсов отбрасываем целиком
    const allowedProductEntries = rawProductEntries.filter((entry) =>
      isAllowedProductUrl(entry.url)
    )
    const rejectedProducts = rawProductEntries.length - allowedProductEntries.length

    // Название/цена/фото, которые автор ввёл вручную
    const productMeta = parseProductMeta(formData.get('productMeta'))

    // Маркетплейс определяем по самой ссылке: одно поле формы на все ссылки
    // раньше подменяло домен (ссылка Ozon уезжала в Wildberries).
    const uniqueLinks = new Map<
      string,
      { index: number; link: string; marketplace: Marketplace; productId: string }
    >()

    for (const entry of allowedProductEntries) {
      const marketplace = detectMarketplace(entry.url)
      const productId = extractProductId(entry.url, marketplace)

      if (!isPlausibleProductId(productId)) continue

      const key = `${marketplace}:${productId}`
      if (!uniqueLinks.has(key)) {
        uniqueLinks.set(key, { index: entry.index, link: entry.url, marketplace, productId })
      }
    }

    const productLinks = limitProductsPerMarketplace(Array.from(uniqueLinks.values()))

    let productsLinked = 0
    let productsUpdated = 0

    for (let index = 0; index < productLinks.length; index++) {
      const { index: sourceIndex, link, marketplace, productId } = productLinks[index]

      try {
        const productRowId = await ensureProduct(supabase, {
          marketplace,
          productId,
          deeplink: link,
        })

        if (!productRowId) continue

        const override = productMeta.get(sourceIndex)

        const { error: linkError } = await supabase
          .from('video_products')
          .insert({
            video_id: videoRow.id,
            product_id: productRowId,
            position: index,
            display_title: override?.title ?? null,
            display_price: override?.price ?? null,
            display_image_url: override?.imageUrl ?? null,
          })

        if (linkError) {
          // 23505 — связь уже есть, это не ошибка
          if (linkError.code !== '23505') {
            console.error('Video-product link error:', linkError.message)
          }
          continue
        }

        productsLinked++
        if (override) productsUpdated++
      } catch (e) {
        console.error('Product linking failed:', e)
      }
    }

    // Новое видео должно сразу попасть в ленту
    revalidateTag('feed')

    return NextResponse.json({
      success: true,
      productsLinked,
      productsUpdated,
      rejectedProducts,
      video: {
        id: videoRow.id,
        title: videoRow.title,
        status: videoRow.status,
        hls_url: videoRow.hls_url,
        description,
      },
    })
  } catch (error: unknown) {
    // Детали — только в серверный лог: клиенту нельзя отдавать тексты драйвера
    logAndSanitize(error, 'internal', 'upload')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }
}

/**
 * Необязательные данные товара из формы:
 * `productMeta = [{"index":0,"title":"…","price":"2990","imageUrl":"https://…"}]`.
 *
 * `index` — позиция в исходном массиве `productUrl`. Невалидные элементы
 * молча отбрасываются: товар всё равно привязывается, просто без оверрайдов.
 */
function parseProductMeta(raw: FormDataEntryValue | null): Map<number, ProductOverrideInput> {
  const result = new Map<number, ProductOverrideInput>()
  if (typeof raw !== 'string' || !raw.trim()) return result

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return result
  }
  if (!Array.isArray(parsed)) return result

  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue

    const record = item as Record<string, unknown>
    const index = Number(record.index)
    if (!Number.isInteger(index) || index < 0) continue

    const override = parseProductOverride({
      title: record.title,
      price: record.price,
      imageUrl: record.imageUrl,
    })

    if (!override.ok || isEmptyProductOverride(override.value)) continue

    result.set(index, override.value)
  }

  return result
}

/** Best-effort удаление файла из Storage: не роняем ответ из-за него. */
async function removeStorageObject(supabase: SupabaseClient, path: string): Promise<void> {
  try {
    const { error } = await supabase.storage.from(STORAGE_BUCKET).remove([path])
    if (error) console.warn('Storage cleanup failed:', error.message)
  } catch (e) {
    console.warn('Storage cleanup threw:', e)
  }
}

/**
 * Откат загрузки видео: удаляем у того провайдера, куда писали.
 * Ошибка удаления только логируется — ответ пользователю уже сформирован.
 */
async function removeVideoSafely(
  supabase: SupabaseClient,
  key: string,
  provider: VideoStorageProvider
): Promise<void> {
  try {
    await removeVideo(supabase, key, provider)
  } catch (e) {
    console.warn('Video cleanup threw:', e)
  }
}

/**
 * Обложка видео: файл `poster` из формы.
 *
 * Путь `<uid>/posters/<ts>.jpg` укладывается в политику bucket
 * (`foldername(name)[1] = auth.uid()`). Любая проблема — повод продолжить
 * загрузку без обложки: сам ролик важнее картинки.
 */
async function uploadPoster(
  supabase: SupabaseClient,
  userId: string,
  raw: FormDataEntryValue | null
): Promise<{ posterUrl: string | null; posterPath: string | null }> {
  const empty = { posterUrl: null, posterPath: null }

  if (!raw || typeof raw === 'string') return empty

  const poster = raw as File
  if (!isAllowedPosterType(poster.type) || !isAllowedPosterSize(poster.size)) {
    console.warn('Poster rejected:', poster.type, poster.size)
    return empty
  }

  const path = `${userId}/posters/${posterFileName()}`

  try {
    const buffer = Buffer.from(await poster.arrayBuffer())
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, buffer, {
        cacheControl: '31536000',
        upsert: false,
        contentType: poster.type,
      })

    if (error) {
      console.warn('Poster upload failed:', error.message)
      return empty
    }

    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path)
    if (!data?.publicUrl) {
      await removeStorageObject(supabase, path)
      return empty
    }

    return { posterUrl: data.publicUrl, posterPath: path }
  } catch (e) {
    console.warn('Poster upload threw:', e)
    return empty
  }
}
