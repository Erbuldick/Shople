import { NextRequest, NextResponse } from 'next/server'
import { logAndSanitize, publicError } from '@/lib/sanitize-error'
import { requireOwnVideo } from '@/lib/api/video-owner'
import { mapVideoProducts } from '@/lib/video-mapping'

export const runtime = 'nodejs'

/**
 * GET /api/videos/[id]/products
 * Товары своего видео для редактора: текущие значения полей и то, что
 * попадёт в карточку, если поле оставить пустым.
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
  if (!access.ok) {
    const kind = access.status === 401 ? 'unauthorized' : access.status === 404 ? 'not_found' : 'internal'
    return NextResponse.json({ error: publicError(kind) }, { status: access.status })
  }

  const { supabase } = access

  const { data, error } = await supabase
    .from('video_products')
    .select(`
      position,
      display_title,
      display_price,
      display_image_url,
      display_deeplink,
      products (id, title, price, image_url, deeplink, marketplace, product_id)
    `)
    .eq('video_id', videoId)

  if (error) {
    logAndSanitize(error, 'internal', 'video-products-list')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  return NextResponse.json({
    products: mapVideoProducts((data as any[]) || []).map((product) => ({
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
    })),
  })
}
