import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { logAndSanitize, publicError } from '@/lib/sanitize-error'
import { requireOwnVideo } from '@/lib/api/video-owner'
import { isValidOrder } from '@/lib/product-order'
import { MAX_PRODUCTS_PER_VIDEO } from '@/lib/constants'
import { FEED_CACHE_TAG } from '@/lib/api/videos'

export const runtime = 'nodejs'

/**
 * PUT /api/videos/[id]/products/order
 *
 * Переписывает `position` товаров видео по присланному порядку. Принимаем
 * **полный** список id: его набор обязан совпадать с текущими связями, иначе
 * можно было бы переставлять чужие товары или подмешать id из другого видео.
 *
 * Позиции обновляются параллельно: товаров максимум 25, и каждая позиция
 * независима. Инвариант — непрерывный ряд 0..n-1 в порядке массива.
 */
export async function PUT(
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

  if (!isValidOrder(body.order, MAX_PRODUCTS_PER_VIDEO)) {
    return NextResponse.json(
      { error: 'Порядок должен быть непустым списком id товаров без повторов' },
      { status: 400 }
    )
  }

  const order = body.order
  const access = await requireOwnVideo(videoId)
  if (!access.ok) {
    const kind = access.status === 401 ? 'unauthorized' : access.status === 404 ? 'not_found' : 'internal'
    return NextResponse.json({ error: publicError(kind) }, { status: access.status })
  }

  const { supabase } = access

  const { data: links, error: linksError } = await supabase
    .from('video_products')
    .select('product_id')
    .eq('video_id', videoId)

  if (linksError) {
    logAndSanitize(linksError, 'internal', 'product-order-list')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  const current = new Set(((links as Array<{ product_id: string }>) || []).map((row) => row.product_id))

  if (current.size !== order.length || order.some((id) => !current.has(id))) {
    return NextResponse.json(
      { error: 'Порядок должен включать ровно те товары, которые привязаны к видео' },
      { status: 409 }
    )
  }

  const results = await Promise.all(
    order.map((productId, index) =>
      supabase
        .from('video_products')
        .update({ position: index })
        .eq('video_id', videoId)
        .eq('product_id', productId)
        .then(({ error }) => error)
    )
  )

  const failed = results.find((error) => error !== null)
  if (failed) {
    logAndSanitize(failed, 'internal', 'product-order-update')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  revalidateTag(FEED_CACHE_TAG)

  return NextResponse.json({ order })
}
