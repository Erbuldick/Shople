import { unstable_cache } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAnonClient } from '@/lib/supabase/anon'
import { getCurrentUserId } from '@/lib/auth/current-user'
import { fetchVideoStatsWith } from './stats'
import type { FeedItemData } from '@/types'

const FEED_LIMIT = 50
const FEED_CACHE_TAG = 'feed'
const FEED_REVALIDATE_SECONDS = 20

type Sort = 'recent' | 'trending'

/** Тип без персональных полей — именно это кешируется. */
type BaseFeedItem = Omit<FeedItemData, 'isLiked' | 'isSaved'>

/**
 * Общая (не персональная) часть ленты: видео, товары, агрегаты.
 * Работает на anon-клиенте — без cookies, чтобы результат можно было кешировать.
 */
async function fetchFeedBase(sort: Sort): Promise<BaseFeedItem[]> {
  const supabase = createAnonClient()
  if (!supabase) return []

  const orderField = sort === 'trending' ? 'view_count' : 'created_at'

  const { data: videos, error } = await supabase
    .from('videos')
    .select(`
      id,
      title,
      description,
      authorName:profiles!videos_creator_id_fkey(display_name),
      authorUsername:profiles!videos_creator_id_fkey(username),
      authorAvatar:profiles!videos_creator_id_fkey(avatar_url),
      hls_url,
      erid_token,
      view_count,
      author_id:creator_id,
      video_products (
        position,
        products (
          id,
          title,
          price,
          image_url,
          deeplink,
          marketplace,
          product_id
        )
      )
    `)
    .eq('status', 'published')
    .order(orderField, { ascending: false })
    .limit(FEED_LIMIT)

  if (error) {
    console.error('Error fetching videos:', error.message)
    return []
  }

  const videoIds = (videos || []).map((v) => v.id)
  const stats = await fetchVideoStatsWith(supabase, videoIds)

  return (videos || []).map((video: any) => {
    const vStats = stats.get(video.id) || { likes: 0, saves: 0, comments: 0 }

    const products = (video.video_products || [])
      .slice()
      .sort((a: any, b: any) => (a.position ?? 0) - (b.position ?? 0))
      .map((link: any) => link.products)
      .filter(Boolean)
      .map((p: any) => ({
        id: p.id,
        title: p.title,
        price: p.price != null ? `${p.price} ₽` : '',
        imageUrl: p.image_url || '',
        deeplink: p.deeplink || '#',
        marketplace: p.marketplace,
        productId: p.product_id,
      }))

    return {
      id: video.id,
      title: video.title,
      description: video.description,
      hlsUrl: video.hls_url,
      eridToken: video.erid_token,
      authorName: video.authorName?.display_name,
      authorUsername: video.authorUsername?.username,
      authorAvatar: video.authorAvatar?.avatar_url,
      authorId: video.author_id,
      viewCount: video.view_count,
      likeCount: vStats.likes,
      saveCount: vStats.saves,
      commentCount: vStats.comments,
      products,
    }
  })
}

const cachedFeedBase = unstable_cache(
  async (sort: Sort) => fetchFeedBase(sort),
  ['feed-base-v1'],
  { revalidate: FEED_REVALIDATE_SECONDS, tags: [FEED_CACHE_TAG] }
)

/**
 * Лента для страницы: общая часть из кеша + персональные лайки/сохранения.
 * При вызове из кешируемого контекста персональные поля не запрашиваются.
 */
export async function fetchFeedVideos(options?: {
  sort?: Sort
  limit?: number
}): Promise<FeedItemData[]> {
  const sort: Sort = options?.sort === 'trending' ? 'trending' : 'recent'

  const base = await cachedFeedBase(sort)
  if (!base.length) return []

  let userId: string | null = null
  try {
    userId = await getCurrentUserId()
  } catch {
    // cookies() недоступен (например, внутри кеша) — отдаём общую ленту
    userId = null
  }

  if (!userId) {
    return base.map((item) => ({ ...item, isLiked: false, isSaved: false }))
  }

  const supabase = await createClient()
  if (!supabase) {
    return base.map((item) => ({ ...item, isLiked: false, isSaved: false }))
  }

  const videoIds = base.map((v) => v.id)

  const [likesRes, savesRes] = await Promise.all([
    supabase.from('video_likes').select('video_id').eq('user_id', userId).in('video_id', videoIds),
    supabase.from('video_saves').select('video_id').eq('user_id', userId).in('video_id', videoIds),
  ])

  const likeSet = new Set((likesRes.data || []).map((l) => l.video_id))
  const saveSet = new Set((savesRes.data || []).map((s) => s.video_id))

  return base.map((item) => ({
    ...item,
    isLiked: likeSet.has(item.id),
    isSaved: saveSet.has(item.id),
  }))
}

export { FEED_CACHE_TAG }
