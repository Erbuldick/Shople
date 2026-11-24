import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const maxDuration = 60

const MAX_FILE_SIZE = 100 * 1024 * 1024 // 100 MB (лимит Storage free tier 1 ГБ)
const STORAGE_BUCKET = 'Videos'

const ALLOWED_MIME = [
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-matroska',
  'video/avi',
  'video/x-msvideo',
]

type Marketplace = 'wb' | 'ozon' | 'yandex' | 'kaspi'

// Определяем маркетплейс по ссылке — только значения из enum БД
function detectMarketplace(url: string): Marketplace {
  const u = url.toLowerCase()
  if (u.includes('wildberries') || u.includes('wb.ru')) return 'wb'
  if (u.includes('ozon')) return 'ozon'
  if (u.includes('market.yandex') || u.includes('market.ru')) return 'yandex'
  if (u.includes('kaspi')) return 'kaspi'
  return 'wb'
}

// Достаём product_id из ссылки маркетплейса
function extractProductId(url: string, marketplace: Marketplace): string {
  const parts = url.split(/[?#]/)[0].split('/').filter(Boolean)

  if (marketplace === 'wb') {
    // /catalog/12345678/detail.aspx
    const i = parts.indexOf('catalog')
    if (i !== -1 && parts[i + 1]) return parts[i + 1]
  }

  if (marketplace === 'ozon') {
    // /product/название-12345678/
    const i = parts.indexOf('product')
    if (i !== -1 && parts[i + 1]) {
      const m = parts[i + 1].match(/(\d{5,})/)
      if (m) return m[1]
      return parts[i + 1]
    }
  }

  if (marketplace === 'yandex') {
    // /product--12345678 или /product/12345678
    const m = url.match(/(\d{5,})/)
    if (m) return m[1]
  }

  if (marketplace === 'kaspi') {
    const i = parts.indexOf('p')
    if (i !== -1 && parts[i + 1]) return parts[i + 1]
  }

  return parts[parts.length - 1] || String(Date.now())
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()

    const file = formData.get('video') as File | null
    const title = (formData.get('title') as string | null)?.trim()
    const description = (formData.get('description') as string | null)?.trim() || null
    const productUrl = (formData.get('productUrl') as string | null)?.trim() || null
    const marketplaceRaw = (formData.get('marketplace') as string | null)?.trim() || null

    // --- Валидация входа ---
    if (!file || !title) {
      return NextResponse.json(
        { error: 'Не указан файл или название' },
        { status: 400 }
      )
    }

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
      console.error('Storage upload error:', uploadError)
      const message = uploadError.message?.includes('Bucket not found')
        ? `Storage bucket «${STORAGE_BUCKET}» не найден — создайте его в Supabase → Storage`
        : uploadError.message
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
        hls_url: urlData.publicUrl,
        status: 'published',
      })
      .select('id, title, status, hls_url')
      .single()

    if (videoError || !videoRow) {
      console.error('Video creation error:', videoError)
      return NextResponse.json(
        { error: videoError?.message || 'Не удалось создать запись видео' },
        { status: 500 }
      )
    }

    // --- Товар + связь с видео (не блокируем загрузку при ошибке) ---
    let productLinked = false
    if (productUrl) {
      try {
        const marketplace: Marketplace = isKnownMarketplace(marketplaceRaw)
          ? (marketplaceRaw as Marketplace)
          : detectMarketplace(productUrl)

        const productId = extractProductId(productUrl, marketplace)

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
              title,
              deeplink: productUrl,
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
              position: 0,
            })

          if (linkError) {
            console.error('Video-product link error:', linkError)
          } else {
            productLinked = true
          }
        }
      } catch (e) {
        console.error('Product linking failed:', e)
      }
    }

    return NextResponse.json({
      success: true,
      productLinked,
      video: {
        id: videoRow.id,
        title: videoRow.title,
        status: videoRow.status,
        hls_url: videoRow.hls_url,
        description,
      },
    })
  } catch (error: unknown) {
    console.error('Upload error:', error)
    return NextResponse.json(
      { error: (error as Error).message || 'Internal server error' },
      { status: 500 }
    )
  }
}

function isKnownMarketplace(value: string | null): boolean {
  return value === 'wb' || value === 'ozon' || value === 'yandex' || value === 'kaspi'
}
