import { unstable_cache } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAnonClient } from '@/lib/supabase/anon'
import { getCurrentUserId } from '@/lib/auth/current-user'
import { toFeedProducts } from '@/lib/video-mapping'
import { isDemoMode } from '@/lib/demo/mode'
import { DEMO_FEED } from '@/lib/demo/fixtures'
import { failLoading } from './errors'
import { fetchVideoStatsWith } from './stats'
import type { FeedItemData } from '@/types'

/** Сколько видео на первой странице ленты. */
const FEED_LIMIT = 50
/** Размер страницы при подгрузке. */
export const FEED_PAGE_SIZE = 20
const FEED_CACHE_TAG = 'feed'
const FEED_REVALIDATE_SECONDS = 20

export type Sort = 'recent' | 'trending'

/** Тип без персональных полей — именно это кешируется. */
type BaseFeedItem = Omit<FeedItemData, 'isLiked' | 'isSaved'>

export interface FeedPage {
  items: FeedItemData[]
  /** Следующий offset или null, если достигнут конец. */
  nextOffset: number | null
}

/**
 * Общая (не персональная) часть ленты: видео, товары, агрегаты.
 * Работает на anon-клиенте — без cookies, чтобы результат можно было кешировать.
 */
async function fetchFeedBase(
  sort: Sort,
  offset: number,
  limit: number
): Promise<BaseFeedItem[]> {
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
      thumbnail_url,
      erid_token,
      view_count,
      author_id:creator_id,
      video_products (
        position,
        display_title,
        display_price,
        display_image_url,
        display_deeplink,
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
    .order('id', { ascending: false })
    .range(offset, offset + limit - 1)

  if (error) {
    // Пустая лента и упавший запрос — разные состояния: страница покажет
    // «Повторить», а не «здесь пока ничего нет»
    failLoading('feed', error)
  }

  const videoIds = (videos || []).map((v) => v.id)
  const stats = await fetchVideoStatsWith(supabase, videoIds)

  return (videos || []).map((video: any) => {
    const vStats = stats.get(video.id) || { likes: 0, saves: 0, comments: 0 }

    return {
      id: video.id,
      title: video.title,
      description: video.description,
      hlsUrl: video.hls_url,
      // Без постера плеер показывал чёрный кадр до первого фрейма
      thumbnailUrl: video.thumbnail_url ?? null,
      eridToken: video.erid_token,
      authorName: video.authorName?.display_name,
      authorUsername: video.authorUsername?.username,
      authorAvatar: video.authorAvatar?.avatar_url,
      authorId: video.author_id,
      viewCount: video.view_count,
      likeCount: vStats.likes,
      saveCount: vStats.saves,
      commentCount: vStats.comments,
      products: toFeedProducts(video.video_products),
    }
  })
}

const cachedFeedBase = unstable_cache(
  async (sort: Sort, offset: number, limit: number) =>
    fetchFeedBase(sort, offset, limit),
  ['feed-base-v2'],
  { revalidate: FEED_REVALIDATE_SECONDS, tags: [FEED_CACHE_TAG] }
)

/** Добавляет персональные лайки/сохранения текущего пользователя. */
async function withPersonal(base: BaseFeedItem[]): Promise<FeedItemData[]> {
  if (!base.length) return []

  let userId: string | null = null
  try {
    userId = await getCurrentUserId()
  } catch {
    // cookies() недоступен (например, внутри кеша) — отдаём общую ленту
    userId = null
  }

  const plain = base.map((item) => ({ ...item, isLiked: false, isSaved: false }))
  if (!userId) return plain

  const supabase = await createClient()
  if (!supabase) return plain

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

/**
 * Лента для страницы: общая часть из кеша + персональные лайки/сохранения.
 * При вызове из кешируемого контекста персональные поля не запрашиваются.
 */
export async function fetchFeedVideos(options?: {
  sort?: Sort
  limit?: number
}): Promise<FeedItemData[]> {
  const page = await fetchFeedPage({ sort: options?.sort, limit: options?.limit ?? FEED_LIMIT })
  return page.items
}

/**
 * Одна страница ленты с пагинацией по offset.
 * Запрашивает limit + 1 запись, чтобы понять, есть ли следующая страница.
 */
export async function fetchFeedPage(options?: {
  sort?: Sort
  offset?: number
  limit?: number
}): Promise<FeedPage> {
  const sort: Sort = options?.sort === 'trending' ? 'trending' : 'recent'
  const offset = Math.max(0, Math.floor(options?.offset ?? 0))
  const limit = Math.min(50, Math.max(1, Math.floor(options?.limit ?? FEED_PAGE_SIZE)))

  // Демо: фикстуры вместо БД. Для «Топа» сортируем по просмотрам.
  if (isDemoMode()) {
    const sorted =
      sort === 'trending'
        ? [...DEMO_FEED].sort((a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0))
        : DEMO_FEED
    const pageItems = sorted.slice(offset, offset + limit)

    return {
      items: pageItems,
      nextOffset: offset + limit < sorted.length ? offset + limit : null,
    }
  }

  const base = await cachedFeedBase(sort, offset, limit + 1)
  const hasMore = base.length > limit
  const pageItems = hasMore ? base.slice(0, limit) : base
  const items = await withPersonal(pageItems)

  return {
    items,
    nextOffset: hasMore ? offset + limit : null,
  }
}

export { FEED_CACHE_TAG, FEED_LIMIT }
