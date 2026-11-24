import { createClient } from '@/lib/supabase/server'
import PublicFeed from '@/components/player/PublicFeed'
import type { FeedItemData } from '@/types'

const FETCH_TIMEOUT = 10000 // 10 seconds

async function getTrendingVideos(): Promise<FeedItemData[]> {
  const supabase = await createClient()

  // Graceful degradation: if Supabase not configured — return empty feed
  if (!supabase) {
    console.warn('Supabase not configured — returning empty feed')
    return []
  }

  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT)

    const { data: videos, error } = await supabase
      .from('videos')
      .select(`
        id,
        title,
        hls_url,
        erid_token,
        profiles (display_name),
        video_products (
          products (
            title,
            price,
            image_url,
            deeplink
          )
        )
      `)
      .eq('status', 'published')
      // TODO: заменить на сортировку по views, когда появится поле для подсмотра
      // Например: .order('view_count', { ascending: false }).gte('created_at', sevenDaysAgo)
      .order('created_at', { ascending: false })

    clearTimeout(timeoutId)

    if (error) {
      console.error('Error fetching trending videos:', error.message)
      return []
    }

    return (videos || []).map((video: any) => ({
      id: video.id,
      title: video.title,
      hlsUrl: video.hls_url,
      eridToken: video.erid_token,
      authorName: video.profiles?.display_name,
      product: video.video_products?.[0]?.products ? {
          id: video.video_products[0].products.id,
          title: video.video_products[0].products.title,
          price: `${video.video_products[0].products.price} ₽`,
          imageUrl: video.video_products[0].products.image_url || '',
          deeplink: video.video_products[0].products.deeplink || '#',
        } : undefined,
    }))
  } catch (error: any) {
    if (error.name === 'AbortError') {
      console.error('Fetch trending videos timeout')
    } else {
      console.error('Failed to fetch trending videos:', error)
    }
    return []
  }
}

export default async function TrendingPage() {
  const items = await getTrendingVideos()

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="px-4 py-6 md:px-6 lg:px-8">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Популярное
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Топ видео за последние 7 дней
        </p>
      </div>

      {items.length > 0 ? (
        <PublicFeed items={items} />
      ) : (
        <div className="flex min-h-[60vh] items-center justify-center px-4">
          <p className="text-sm text-[var(--text-tertiary)]">
            Скоро здесь появятся популярные видео
          </p>
        </div>
      )}
    </div>
  )
}
