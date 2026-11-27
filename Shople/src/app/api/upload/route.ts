import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
  detectMarketplace,
  extractProductId,
  isKnownMarketplace,
  type Marketplace,
} from '@/lib/marketplace'
import { isKnownCategory } from '@/lib/categories'
import { isAllowedProductUrl } from '@/lib/url-guard'
import { logAndSanitize, publicError } from '@/lib/sanitize-error'
import { rateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const maxDuration = 60

const MAX_FILE_SIZE = 100 * 1024 * 1024 // 100 MB (лимит Storage free tier 1 ГБ)
const STORAGE_BUCKET = 'Videos'
const UPLOAD_LIMIT = 10            // загрузок
const UPLOAD_WINDOW_MS = 60 * 60 * 1000 // в час
const MAX_PRODUCTS = 5            // товаров на одно видео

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

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()

    const file = formData.get('video') as File | null
    const rawTitle = (formData.get('title') as string | null)?.trim()
    const description = (formData.get('description') as string | null)?.trim() || null
    const marketplaceRaw = (formData.get('marketplace') as string | null)?.trim() || null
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

    if (title.length > 200) {
      return NextResponse.json(
        { error: 'Название длиннее 200 символов' },
        { status: 400 }
      )
    }

    if (description && description.length > 2000) {
      return NextResponse.json(
        { error: 'Описание длиннее 2000 символов' },
        { status: 400 }
      )
    }

    if (file.size > MAX_FILE_SIZE) {
      const mb = (file.size / 1024 / 1024).toFixed(0)
      return NextResponse.json(
        { error: `Файл слишком большой: ${mb} МБ. Максимум 100 МБ.` },
        { status: 413 }
      )
    }

    if (file.type && !ALLOWED_MIME.includes(file.type)) {
      return NextResponse.json(
        { error: `Неподдерживаемый формат: ${file.type}` },
        { status: 400 }
      )
    }

    // --- Авторизация ---
    const supabase = await createClient()
    if (!supabase) {
      return NextResponse.json(
        { error: 'Supabase не настроен' },
        { status: 500 }
      )
    }

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // --- Ограничение частоты загрузок ---
    const limit = rateLimit(`upload:${user.id}`, UPLOAD_LIMIT, UPLOAD_WINDOW_MS)
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Слишком много загрузок. Попробуйте через ${Math.ceil(limit.retryAfterSec / 60)} мин. (лимит: ${UPLOAD_LIMIT} в час)`,
        },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSec) } }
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
        status: 'published',
      })
      .select('id, title, status, hls_url, category')
      .single()

    if (videoError || !videoRow) {
      logAndSanitize(videoError, 'internal', 'upload-video')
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

    const productUrls = Array.from(new Set(allowedProductUrls)).slice(0, MAX_PRODUCTS)

    let productsLinked = 0

    for (let index = 0; index < productUrls.length; index++) {
      const link = productUrls[index]

      try {
        const marketplace: Marketplace = isKnownMarketplace(marketplaceRaw)
          ? (marketplaceRaw as Marketplace)
          : detectMarketplace(link)

        const productId = extractProductId(link, marketplace)

        // Переиспользуем существующий товар (unique marketplace + product_id)
        const { data: existing } = await supabase
          .from('products')
          .select('id')
          .eq('marketplace', marketplace)
          .eq('product_id', productId)
          .maybeSingle()

        let productRowId = existing?.id

        if (!productRowId) {
          const { data: created, error: productError } = await supabase
            .from('products')
            .insert({
              marketplace,
              product_id: productId,
              // Название видео больше не подставляем: у товара своё имя
              title: `${MARKETPLACE_LABELS[marketplace]} · ${productId}`,
              deeplink: link,
            })
            .select('id')
            .single()

          if (productError) {
            console.error('Product creation error:', productError)
          }
          productRowId = created?.id
        }

        if (productRowId) {
          const { error: linkError } = await supabase
            .from('video_products')
            .insert({
              video_id: videoRow.id,
              product_id: productRowId,
              position: index,
            })

          if (linkError) {
            console.error('Video-product link error:', linkError)
          } else {
            productsLinked++
          }
        }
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
    logAndSanitize(error, 'internal', 'upload')
    return NextResponse.json(
      { error: (error as Error).message || 'Internal server error' },
      { status: 500 }
    )
  }
}
