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
import { isKnownCategory } from '@/lib/categories'
import { isAllowedProductUrl } from '@/lib/url-guard'
import { logAndSanitize, publicError } from '@/lib/sanitize-error'
import { rateLimit } from '@/lib/rate-limit'
import {
  MAX_PRODUCTS_PER_VIDEO,
  MAX_VIDEO_SIZE_BYTES,
  MAX_VIDEO_SIZE_MB,
} from '@/lib/constants'

export const runtime = 'nodejs'
export const maxDuration = 60

const STORAGE_BUCKET = 'Videos'
const UPLOAD_LIMIT = 10 // загрузок
const UPLOAD_WINDOW_MS = 60 * 60 * 1000 // в час

const MARKETPLACE_LABELS: Record<Marketplace, string> = {
  wb: 'Wildberries',
  ozon: 'Ozon',
  yandex: 'Яндекс Маркет',
  kaspi: 'Kaspi',
}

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

    // --- Загрузка файла в Storage: путь всегда <user_id>/<file> ---
    const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const storagePath = `${user.id}/${Date.now()}-${safeFileName}`
    const fileBuffer = Buffer.from(await file.arrayBuffer())

    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(storagePath, fileBuffer, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type || 'video/mp4',
      })

    if (uploadError) {
      logAndSanitize(uploadError, 'internal', 'upload-storage')
      const message = uploadError.message?.includes('Bucket not found')
        ? `Storage bucket «${STORAGE_BUCKET}» не найден — создайте его в Supabase → Storage`
        : publicError('internal')
      return NextResponse.json({ error: message }, { status: 500 })
    }

    const { data: urlData } = supabase.storage
      .from(STORAGE_BUCKET)
      .getPublicUrl(storagePath)

    if (!urlData?.publicUrl) {
      await removeStorageObject(supabase, storagePath)
      return NextResponse.json(
        { error: 'Не удалось получить публичный URL файла' },
        { status: 500 }
      )
    }

    // --- Создаём запись видео (возвращаем реальный id) ---
    const { data: videoRow, error: videoError } = await supabase
      .from('videos')
      .insert({
        creator_id: user.id,
        title,
        description,
        category,
        hls_url: urlData.publicUrl,
        status: 'draft',
      })
      .select('id, title, status, hls_url, category')
      .single()

    if (videoError || !videoRow) {
      logAndSanitize(videoError, 'internal', 'upload-video')
      // Файл уже в Storage — без этого он остаётся сиротой и занимает место
      await removeStorageObject(supabase, storagePath)
      return NextResponse.json(
        { error: publicError('internal') },
        { status: 500 }
      )
    }

    // --- Товары + связи с видео (до 5; ошибки не блокируют загрузку) ---
    const rawProductUrls = formData
      .getAll('productUrl')
      .map((value) => String(value ?? '').trim())
      .filter((value) => value.length > 0)

    // Ссылки не с доменов маркетплейсов отбрасываем целиком
    const allowedProductUrls = rawProductUrls.filter((value) => isAllowedProductUrl(value))
    const rejectedProducts = rawProductUrls.length - allowedProductUrls.length

    // Маркетплейс определяем по самой ссылке: одно поле формы на все ссылки
    // раньше подменяло домен (ссылка Ozon уезжала в Wildberries).
    const uniqueLinks = new Map<string, { link: string; marketplace: Marketplace; productId: string }>()

    for (const link of allowedProductUrls) {
      const marketplace = detectMarketplace(link)
      const productId = extractProductId(link, marketplace)

      if (!isPlausibleProductId(productId)) continue

      const key = `${marketplace}:${productId}`
      if (!uniqueLinks.has(key)) uniqueLinks.set(key, { link, marketplace, productId })
    }

    const productLinks = Array.from(uniqueLinks.values()).slice(0, MAX_PRODUCTS_PER_VIDEO)

    let productsLinked = 0

    for (let index = 0; index < productLinks.length; index++) {
      const { link, marketplace, productId } = productLinks[index]

      try {
        const productRowId = await ensureProduct(supabase, {
          marketplace,
          productId,
          deeplink: link,
        })

        if (!productRowId) continue

        const { error: linkError } = await supabase
          .from('video_products')
          .insert({
            video_id: videoRow.id,
            product_id: productRowId,
            position: index,
          })

        if (linkError) {
          // 23505 — связь уже есть, это не ошибка
          if (linkError.code !== '23505') {
            console.error('Video-product link error:', linkError.message)
          }
          continue
        }

        productsLinked++
      } catch (e) {
        console.error('Product linking failed:', e)
      }
    }

    // Новое видео должно сразу попасть в ленту
    revalidateTag('feed')

    return NextResponse.json({
      success: true,
      productsLinked,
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

/** Товар переиспользуется по (marketplace, product_id). Гонка → повторное чтение. */
async function ensureProduct(
  supabase: SupabaseClient,
  input: { marketplace: Marketplace; productId: string; deeplink: string }
): Promise<string | null> {
  const { marketplace, productId, deeplink } = input

  const findExisting = async (): Promise<string | null> => {
    const { data, error } = await supabase
      .from('products')
      .select('id')
      .eq('marketplace', marketplace)
      .eq('product_id', productId)
      .limit(1)
      .maybeSingle()

    if (error) {
      console.error('Product lookup error:', error.message)
      return null
    }
    return data?.id ?? null
  }

  const existingId = await findExisting()
  if (existingId) return existingId

  const { data: created, error } = await supabase
    .from('products')
    .insert({
      marketplace,
      product_id: productId,
      // Название видео больше не подставляем: у товара своё имя
      title: `${MARKETPLACE_LABELS[marketplace]} · ${productId}`,
      deeplink,
    })
    .select('id')
    .single()

  if (error) {
    // Параллельная загрузка успела создать тот же товар
    if (error.code === '23505') return findExisting()

    console.error('Product creation error:', error.message)
    return null
  }

  return created?.id ?? null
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
