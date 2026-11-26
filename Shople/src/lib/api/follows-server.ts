import { createClient } from '@/lib/supabase/server'
import type { FeedItemData } from '@/types'

export interface AuthorStats {
  followers: number
  following: number
  videos: number
}

/** Видео авторов, на которых подписан текущий пользователь. */
export async function fetchFollowingFeed(limit = 50): Promise<FeedItemData[]> {
  const supabase = await createClient()
  if (!supabase) {
    console.warn('[following] supabase client not created')
    return []
  }

  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError) {
    console.warn('[following] getUser error:', userError.message)
  }
  if (!user) {
    console.warn('[following] no user in session — cookies not passed?')
    return []
  }

  // Список авторов, на которых подписан
  const { data: follows, error: followsError } = await supabase
    .from('follows')
    .select('following_id')
    .eq('follower_id', user.id)

  if (followsError) {
    console.error('[following] follows query error:', followsError.message)
    return []
  }

  const authorIds = (follows || []).map((f: { following_id: string }) => f.following_id)
  console.log(`[following] user=${user.id} follows=${authorIds.length}`)
  if (authorIds.length === 0) return []

  const { data, error } = await supabase
    .from('videos')
    .select(`
      id,
      title,
      description,
      thumbnail_url,
      hls_url,
      erid_token,
      view_count,
      creator_id,
      created_at,
      profiles (display_name, username, avatar_url),
      video_products (
        position,
        products (id, title, price, image_url, deeplink, marketplace, product_id)
      )
    `)
    .eq('status', 'published')
    .in('creator_id', authorIds)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) {
    console.error('[following] videos query error:', error.message)
    return []
  }

  console.log(`[following] videos found: ${(data || []).length}`)

  return (data || []).map((row: any) => {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles

    const products = (row.video_products || [])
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
        marketplace: p.marketplace ?? undefined,
        productId: p.product_id ?? undefined,
      }))

    return {
      id: row.id,
      title: row.title,
      description: row.description,
      hlsUrl: row.hls_url,
      thumbnailUrl: row.thumbnail_url,
      eridToken: row.erid_token,
      viewCount: row.view_count,
      authorId: row.creator_id,
      authorName: profile?.display_name ?? null,
      authorUsername: profile?.username ?? null,
      authorAvatar: profile?.avatar_url ?? null,
      products,
    } as FeedItemData
  })
}

/** Счётчики автора для страницы профиля. */
export async function fetchAuthorStats(authorId: string): Promise<AuthorStats> {
  const supabase = await createClient()
  if (!supabase) return { followers: 0, following: 0, videos: 0 }

  const [followers, following, videos] = await Promise.all([
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', authorId),
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', authorId),
    supabase
      .from('videos')
      .select('*', { count: 'exact', head: true })
      .eq('creator_id', authorId)
      .eq('status', 'published'),
  ])

  return {
    followers: followers.count ?? 0,
    following: following.count ?? 0,
    videos: videos.count ?? 0,
  }
}

/** Подписан ли текущий пользователь на автора (SSR). */
export async function fetchIsFollowing(authorId: string): Promise<boolean> {
  const supabase = await createClient()
  if (!supabase) return false

  const { data: { user } } = await supabase.auth.getUser()
  if (!user || user.id === authorId) return false

  const { data } = await supabase
    .from('follows')
    .select('follower_id')
    .eq('follower_id', user.id)
    .eq('following_id', authorId)
    .maybeSingle()

  return !!data
}

/** Текущий пользователь (для кнопок подписки). */
export async function fetchCurrentUserId(): Promise<string | null> {
  const supabase = await createClient()
  if (!supabase) return null
  const { data: { user } } = await supabase.auth.getUser()
  return user?.id ?? null
}
