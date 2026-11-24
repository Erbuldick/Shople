import { createClient } from '@/lib/supabase/server'
import type { FeedItemData } from '@/types'

export async function fetchPublishedVideos(): Promise<FeedItemData[]> {
  const supabase = await createClient()

  if (!supabase) {
    console.warn('Supabase not configured — returning empty feed')
    return []
  }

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
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching videos:', error)
    return []
  }

  return (videos || []).map((video: any) => ({
    id: video.id,
    title: video.title,
    hlsUrl: video.hls_url,
    eridToken: video.erid_token,
    authorName: video.profiles?.display_name,
    product: video.video_products?.[0]?.products ? {
      title: video.video_products[0].products.title,
      price: `${video.video_products[0].products.price} ₽`,
      imageUrl: video.video_products[0].products.image_url || '',
      deeplink: video.video_products[0].products.deeplink || '#',
    } : undefined,
  }))
}
