import { createClient } from '@/lib/supabase/server'
import { isDemoMode } from '@/lib/demo/mode'
import { DEMO_EXPLORE } from '@/lib/demo/fixtures'
import { VIDEO_CATEGORIES, type VideoCategory } from '@/lib/categories'
import { mapVideoProducts } from '@/lib/video-mapping'
import { failLoading } from './errors'

export interface ExploreVideo {
  id: string
  title: string
  authorId: string | null
  authorName: string | null
  authorUsername: string | null
  category: string | null
  thumbnailUrl: string | null
  hlsUrl: string | null
  viewCount: number
}

export interface ExploreProduct {
  id: string
  title: string
  price: string | null
  imageUrl: string | null
  deeplink: string | null
  /** Партнёрская короткая ссылка (Mobzio). */
  affiliateUrl: string | null
  marketplace: string | null
  productId: string | null
}

export interface ExploreData {
  videos: ExploreVideo[]
  products: ExploreProduct[]
  categories: VideoCategory[]
}

const EMPTY: ExploreData = { videos: [], products: [], categories: [] }

/** Published-видео + привязанные товары + категории, реально присутствующие в данных. */
export async function fetchExploreData(): Promise<ExploreData> {
  if (isDemoMode()) return DEMO_EXPLORE

  const supabase = await createClient()
  if (!supabase) return EMPTY

  const { data, error } = await supabase
    .from('videos')
    .select(`
      id,
      title,
      category,
      thumbnail_url,
      hls_url,
      view_count,
      creator_id,
      profiles (display_name, username),
      video_products (
        position,
        display_title,
        display_price,
        display_image_url,
        display_deeplink,
        products (id, title, price, image_url, deeplink, marketplace, product_id)
      )
    `)
    .eq('status', 'published')
    .order('created_at', { ascending: false })
    .limit(200)

  if (error) {
    // Каталог без результатов и сломанный каталог — не одно и то же
    failLoading('explore', error)
  }

  const videos: ExploreVideo[] = []
  const productMap = new Map<string, ExploreProduct>()
  const usedCategories = new Set<string>()

  for (const row of (data || []) as any[]) {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles

    videos.push({
      id: row.id,
      title: row.title,
      authorId: row.creator_id ?? null,
      authorName: profile?.display_name ?? null,
      authorUsername: profile?.username ?? null,
      category: row.category ?? null,
      thumbnailUrl: row.thumbnail_url ?? null,
      hlsUrl: row.hls_url ?? null,
      viewCount: Number(row.view_count ?? 0),
    })

    if (row.category) usedCategories.add(row.category)

    for (const product of mapVideoProducts(row.video_products)) {
      if (!productMap.has(product.id)) {
        productMap.set(product.id, {
          id: product.id,
          title: product.title,
          price: product.priceLabel || null,
          imageUrl: product.imageUrl,
          deeplink: product.deeplink,
          affiliateUrl: product.affiliateUrl,
          marketplace: product.marketplace,
          productId: product.productId,
        })
      }
    }
  }

  return {
    videos,
    products: Array.from(productMap.values()),
    // Показываем только категории с реальными видео
    categories: VIDEO_CATEGORIES.filter((c) => usedCategories.has(c.id)),
  }
}
