import { createClient } from '@/lib/supabase/server'
import { createBrowserClient } from '@/lib/supabase/client'
import type { FeedItemData } from '@/types'

const FETCH_TIMEOUT = 10000 // 10 seconds

export async function fetchFeedVideos(options?: { sort?: 'recent' | 'trending' }): Promise<FeedItemData[]> {
  const supabase = await createClient()

  // Graceful degradation
  if (!supabase) {
    console.warn('Supabase not configured — returning empty feed')
    return []
  }

  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT)

    // Определяем сортировку
    const orderField = options?.sort === 'trending' ? 'view_count' : 'created_at'
    const orderDirection = options?.sort === 'trending' ? { ascending: false } : { ascending: false } as const

    // Получаем текущего пользователя для isLiked/isSaved
    const { data: { user } } = await supabase.auth.getUser()
    const userId = user?.id

    const query = supabase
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
      .order(orderField, orderDirection)

    const { data: videos, error } = await query
    clearTimeout(timeoutId)

    if (error) {
      console.error('Error fetching videos:', error.message)
      return []
    }

    // Собираем isLiked/isSaved через browser client если есть авторизация
    let likeSet = new Set<string>()
    let saveSet = new Set<string>()

    if (userId) {
      const browserClient = createBrowserClient()
      if (browserClient) {
        const videoIds = (videos || []).map(v => v.id)

        const [likesRes, savesRes] = await Promise.all([
          browserClient.from('video_likes').select('video_id').eq('user_id', userId).in('video_id', videoIds),
          browserClient.from('video_saves').select('video_id').eq('user_id', userId).in('video_id', videoIds),
        ])

        if (!likesRes.error) likeSet = new Set(likesRes.data.map(l => l.video_id))
        if (!savesRes.error) saveSet = new Set(savesRes.data.map(s => s.video_id))
      }
    }

    // Собираем счётчики через отдельные подзапросы
    const counts = await getVideoCounts(videos?.map(v => v.id) || [])

    return (videos || []).map((video: any) => {
      const vCounts = counts.get(video.id) || { likes: 0, saves: 0, comments: 0 }

      // Все товары видео, в порядке position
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
        likeCount: vCounts.likes,
        saveCount: vCounts.saves,
        commentCount: vCounts.comments,
        isLiked: likeSet.has(video.id),
        isSaved: saveSet.has(video.id),
        products,
      }
    })
  } catch (error: any) {
    if (error.name === 'AbortError') {
      console.error('Fetch videos timeout')
    } else {
      console.error('Failed to fetch videos:', error)
    }
    return []
  }
}

// Подсчёт лайков/сохранений/комментариев для списка video IDs
async function getVideoCounts(videoIds: string[]): Promise<Map<string, { likes: number; saves: number; comments: number }>> {
  const supabase = await createClient()
  const map = new Map<string, { likes: number; saves: number; comments: number }>()
  if (!supabase || videoIds.length === 0) return map

  try {
    const [likesRes, savesRes, commentsRes] = await Promise.all([
      supabase.from('video_likes').select('video_id, count', { count: 'exact' }).in('video_id', videoIds) as any,
      supabase.from('video_saves').select('video_id, count', { count: 'exact' }).in('video_id', videoIds) as any,
      supabase.from('comments').select('video_id, count', { count: 'exact' }).in('video_id', videoIds) as any,
    ])

    const likeMap = groupCounts(likesRes.data as { video_id: string }[] || [])
    const saveMap = groupCounts(savesRes.data as { video_id: string }[] || [])
    const commentMap = groupCounts(commentsRes.data as { video_id: string }[] || [])

    for (const id of videoIds) {
      map.set(id, {
        likes: likeMap.get(id) || 0,
        saves: saveMap.get(id) || 0,
        comments: commentMap.get(id) || 0,
      })
    }
  } catch (e) {
    console.warn('Count fetch failed:', e)
  }

  return map
}

function groupCounts(rows: { video_id: string }[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const r of rows) {
    m.set(r.video_id, (m.get(r.video_id) || 0) + 1)
  }
  return m
}

// Client-side social actions moved to social.ts