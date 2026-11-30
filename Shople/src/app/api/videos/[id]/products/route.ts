import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import type { SupabaseClient } from '@supabase/supabase-js'
import { logAndSanitize, publicError } from '@/lib/sanitize-error'
import { requireOwnVideo } from '@/lib/api/video-owner'
import { ensureProduct, nextProductPosition } from '@/lib/api/products'
import { mapVideoProducts, type NormalizedProduct } from '@/lib/video-mapping'
import { parseProductOverride } from '@/lib/product-input'
import { detectMarketplace, extractProductId, isPlausibleProductId, MARKETPLACE_LABELS } from '@/lib/marketplace'
import { isAllowedAffiliateUrl, isAllowedProductUrl } from '@/lib/url-guard'
import { MAX_PRODUCTS_PER_MARKETPLACE } from '@/lib/constants'
import { FEED_CACHE_TAG } from '@/lib/api/videos'

export const runtime = 'nodejs'

/**
 * Товары видео: список для редактора и добавление новой связи.
 *
 * Связь — это `video_products`: каталог `products` общий, поэтому новый товар
 * сначала «находится или создаётся» в каталоге, а потом привязывается к видео
 * с презентационными полями и позицией в конце списка.
 */

/** Поля связи, которые нужны редактору и витрине. */
const LINK_SELECT = `
  position,
  display_title,
  display_price,
  display_image_url,
  display_deeplink,
  products (id, title, price, image_url, deeplink, marketplace, product_id)
`

/** Единый формат товара для редактора — один на GET и POST. */
function toEditorProduct(product: NormalizedProduct) {
  return {
    id: product.id,
    // Пустая строка — «поле не заполнено»: редактор не показывает заглушку
    title: product.titleForEditor,
    price: product.priceValue,
    imageUrl: product.imageUrl,
    /** Партнёрская короткая ссылка (Mobzio) */
    affiliateUrl: product.affiliateUrl ?? '',
    displayTitle: product.title,
    marketplace: product.marketplace,
    marketplaceLabel: product.marketplaceLabel,
    productId: product.productId,
    isTitleFallback: product.isTitleFallback,
  }
}

function accessResponse(status: 401 | 404 | 500) {
  const kind = status === 401 ? 'unauthorized' : status === 404 ? 'not_found' : 'internal'
  return NextResponse.json({ error: publicError(kind) }, { status })
}

/**
 * GET /api/videos/[id]/products
 * Товары своего видео: текущие значения полей и то, что попадёт в карточку,
 * если поле оставить пустым.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: videoId } = await params
  if (!videoId) {
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }

  const access = await requireOwnVideo(videoId)
  if (!access.ok) return accessResponse(access.status)

  const { supabase } = access

  const { data, error } = await supabase
    .from('video_products')
    .select(LINK_SELECT)
    .eq('video_id', videoId)

  if (error) {
    logAndSanitize(error, 'internal', 'video-products-list')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  return NextResponse.json({
    products: mapVideoProducts((data as any[]) || []).map(toEditorProduct),
  })
}

/**
 * POST /api/videos/[id]/products
 * Добавить товар к уже загруженному видео.
 *
 * Тело: `{ productUrl, title?, price?, imageUrl?, affiliateUrl? }`.
 * Товар каталога переиспользуется по `(marketplace, product_id)`.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: videoId } = await params
  if (!videoId) {
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }

  const productUrl = typeof body.productUrl === 'string' ? body.productUrl.trim() : ''
  if (!productUrl || !isAllowedProductUrl(productUrl)) {
    return NextResponse.json(
      { error: 'Ссылка должна вести на товар Wildberries, Ozon, Яндекс Маркета или Kaspi' },
      { status: 400 }
    )
  }

  const marketplace = detectMarketplace(productUrl)
  const productId = extractProductId(productUrl, marketplace)
  if (!isPlausibleProductId(productId)) {
    return NextResponse.json(
      { error: 'Не удалось определить артикул товара в ссылке' },
      { status: 400 }
    )
  }

  const parsed = parseProductOverride({
    title: body.title,
    price: body.price,
    imageUrl: body.imageUrl,
  })
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 })
  }

  const affiliateRaw =
    typeof body.affiliateUrl === 'string'
      ? body.affiliateUrl.trim()
      : body.affiliateUrl === null
        ? ''
        : undefined

  if (affiliateRaw !== undefined && affiliateRaw !== '' && !isAllowedAffiliateUrl(affiliateRaw)) {
    return NextResponse.json(
      { error: 'Партнёрская ссылка должна быть https на домене mobz.site или mobz.market' },
      { status: 400 }
    )
  }

  const access = await requireOwnVideo(videoId)
  if (!access.ok) return accessResponse(access.status)

  const { supabase } = access

  const links = await loadLinks(supabase, videoId)
  if (links.error) {
    logAndSanitize(links.error, 'internal', 'video-products-add-list')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  // Лимит — на маркетплейс, а не на видео: 5 товаров Ozon и 5 WB допустимы
  const sameMarketplace = links.rows.filter((row) => {
    const product = Array.isArray(row.products) ? row.products[0] : row.products
    return product?.marketplace === marketplace
  }).length

  if (sameMarketplace >= MAX_PRODUCTS_PER_MARKETPLACE) {
    return NextResponse.json(
      {
        error: `У ${MARKETPLACE_LABELS[marketplace]} уже ${MAX_PRODUCTS_PER_MARKETPLACE} товаров — больше нельзя`,
      },
      { status: 409 }
    )
  }

  const alreadyLinked = links.rows.some((row) => {
    const product = Array.isArray(row.products) ? row.products[0] : row.products
    return product?.marketplace === marketplace && product?.product_id === productId
  })

  if (alreadyLinked) {
    return NextResponse.json({ error: 'Этот товар уже привязан к видео' }, { status: 409 })
  }

  const catalogId = await ensureProduct(supabase, {
    marketplace,
    productId,
    deeplink: productUrl,
  })

  if (!catalogId) {
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  const { error: insertError } = await supabase.from('video_products').insert({
    video_id: videoId,
    product_id: catalogId,
    position: nextProductPosition(links.rows),
    display_title: parsed.value.title,
    display_price: parsed.value.price,
    display_image_url: parsed.value.imageUrl,
    // Пустая строка — не значение: CHECK пропускает только null или https
    display_deeplink: affiliateRaw || null,
  })

  if (insertError) {
    // Гонка: параллельный запрос успел привязать тот же товар
    if (insertError.code === '23505') {
      return NextResponse.json({ error: 'Этот товар уже привязан к видео' }, { status: 409 })
    }
    logAndSanitize(insertError, 'internal', 'video-products-add')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  revalidateTag(FEED_CACHE_TAG)

  // Читаем связь заново: ответ должен совпадать с тем, что отдаёт GET
  const created = await loadLinks(supabase, videoId, catalogId)
  const product = created.error
    ? null
    : (mapVideoProducts(created.rows as any[]).map(toEditorProduct)[0] ?? null)

  return NextResponse.json({ product }, { status: 201 })
}

interface LinkRow {
  position?: number | null
  products?: any
}

/** Связи видео (или одна связь конкретного товара каталога). */
async function loadLinks(
  supabase: SupabaseClient,
  videoId: string,
  catalogId?: string
): Promise<{ rows: LinkRow[]; error: { message: string } | null }> {
  let query = supabase.from('video_products').select(LINK_SELECT).eq('video_id', videoId)
  if (catalogId) query = query.eq('product_id', catalogId)

  const { data, error } = await query
  return { rows: (data as LinkRow[]) || [], error: error ?? null }
}
