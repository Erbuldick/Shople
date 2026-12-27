import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { logAndSanitize, publicError } from '@/lib/sanitize-error'
import { parseProductOverride } from '@/lib/product-input'
import { isAllowedAffiliateUrl } from '@/lib/url-guard'
import { requireOwnVideo } from '@/lib/api/video-owner'
import { FEED_CACHE_TAG } from '@/lib/api/videos'

export const runtime = 'nodejs'

interface RouteContext {
  params: Promise<{ id: string; productId: string }>
}

/** `productId` — uuid строки каталога, а не артикул маркетплейса. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function accessError(status: 401 | 404 | 500) {
  const kind = status === 401 ? 'unauthorized' : status === 404 ? 'not_found' : 'internal'
  return NextResponse.json({ error: publicError(kind) }, { status })
}

/**
 * PATCH /api/videos/[id]/products/[productId]
 * Правка презентации товара в конкретном видео: название, цена, фото.
 * Пустое значение сбрасывает оверрайд — карточка снова берёт данные каталога.
 */
export async function PATCH(req: NextRequest, { params }: RouteContext) {
  const { id: videoId, productId } = await params
  if (!videoId || !productId) {
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }
  // Кривой id давал 500 из Postgres (`invalid input syntax for type uuid`)
  if (!UUID.test(productId)) return accessError(404)

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }

  const parsed = parseProductOverride({
    title: body.title,
    price: body.price,
    imageUrl: body.imageUrl,
  })
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 })
  }

  // Партнёрская короткая ссылка (Mobzio): отдельное поле, свой allowlist
  const affiliateRaw =
    typeof body.affiliateUrl === 'string' ? body.affiliateUrl.trim() : body.affiliateUrl === null ? '' : undefined

  if (affiliateRaw !== undefined && affiliateRaw !== '' && !isAllowedAffiliateUrl(affiliateRaw)) {
    return NextResponse.json(
      { error: 'Партнёрская ссылка должна быть https на домене mobz.site или mobz.market' },
      { status: 400 }
    )
  }

  const affiliateUrl = affiliateRaw === undefined ? undefined : affiliateRaw || null

  const access = await requireOwnVideo(videoId)
  if (!access.ok) return accessError(access.status)

  const { supabase } = access

  const patch: Record<string, unknown> = {
    display_title: parsed.value.title,
    display_price: parsed.value.price,
    display_image_url: parsed.value.imageUrl,
  }
  // Не присланное поле не трогаем: сброс — это явная пустая строка или null
  if (affiliateUrl !== undefined) patch.display_deeplink = affiliateUrl

  const { data, error } = await supabase
    .from('video_products')
    .update(patch)
    .eq('video_id', videoId)
    .eq('product_id', productId)
    .select('video_id, product_id, display_title, display_price, display_image_url, display_deeplink')

  if (error) {
    logAndSanitize(error, 'internal', 'product-update')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  if (!data || data.length === 0) {
    return accessError(404)
  }

  revalidateTag(FEED_CACHE_TAG)

  return NextResponse.json({
    product: {
      videoId,
      productId,
      title: data[0].display_title,
      price: data[0].display_price,
      imageUrl: data[0].display_image_url,
      affiliateUrl: data[0].display_deeplink,
    },
  })
}

/**
 * DELETE /api/videos/[id]/products/[productId]
 * Отвязывает товар от видео. Запись каталога `products` остаётся: она общая.
 */
export async function DELETE(_req: NextRequest, { params }: RouteContext) {
  const { id: videoId, productId } = await params
  if (!videoId || !productId) {
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }
  if (!UUID.test(productId)) return accessError(404)

  const access = await requireOwnVideo(videoId)
  if (!access.ok) return accessError(access.status)

  const { supabase } = access

  const { data, error } = await supabase
    .from('video_products')
    .delete()
    .eq('video_id', videoId)
    .eq('product_id', productId)
    .select('product_id')

  if (error) {
    logAndSanitize(error, 'internal', 'product-delete')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  if (!data || data.length === 0) {
    return accessError(404)
  }

  revalidateTag(FEED_CACHE_TAG)

  return new NextResponse(null, { status: 204 })
}
