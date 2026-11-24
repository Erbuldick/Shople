import { createClient } from '@/lib/supabase/server'
import PublicFeed from '@/components/player/PublicFeed'
import type { FeedItemData } from '@/types'

const FETCH_TIMEOUT = 10000 // 10 seconds

async function getPublishedVideos(): Promise<FeedItemData[]> {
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
        description,
        hls_url,
        erid_token,
        creator_id,
        view_count,
        profiles (display_name, avatar_url),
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
      .order('created_at', { ascending: false })

    clearTimeout(timeoutId)

    if (error) {
      console.error('Error fetching videos:', error.message)
      return []
    }

    return (videos || []).map((video: any) => ({
      id: video.id,
      title: video.title,
      description: video.description,
      hlsUrl: video.hls_url,
      eridToken: video.erid_token,
      authorId: video.creator_id,
      authorName: video.profiles?.display_name,
      authorAvatar: video.profiles?.avatar_url,
      viewCount: video.view_count,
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
      console.error('Fetch videos timeout')
    } else {
      console.error('Failed to fetch videos:', error)
    }
    return []
  }
}

export default async function Home() {
  const items = await getPublishedVideos()

  return (
    <div className="h-screen overflow-hidden bg-[var(--background)]">
      <PublicFeed items={items} />
    </div>
  )
}
