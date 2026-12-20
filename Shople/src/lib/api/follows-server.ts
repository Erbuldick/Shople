import { createClient } from '@/lib/supabase/server'
import { isDemoMode } from '@/lib/demo/mode'
import { DEMO_AUTHOR_STATS, DEMO_FOLLOWING_FEED, DEMO_USER } from '@/lib/demo/fixtures'
import { toFeedProducts } from '@/lib/video-mapping'
import { failLoading } from './errors'
import { fetchVideoStatsWith } from './stats'
import type { FeedItemData } from '@/types'

export interface AuthorStats {
  followers: number
  following: number
  videos: number
}

/** Видео авторов, на которых подписан текущий пользователь. */
export async function fetchFollowingFeed(limit = 50): Promise<FeedItemData[]> {
  if (isDemoMode()) return DEMO_FOLLOWING_FEED.slice(0, limit)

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
    failLoading('following-follows', followsError)
  }

  const authorIds = (follows || []).map((f: { following_id: string }) => f.following_id)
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
        display_title,
        display_price,
        display_image_url,
        display_deeplink,
        products (id, title, price, image_url, deeplink, marketplace, product_id)
      )
    `)
    .eq('status', 'published')
    .in('creator_id', authorIds)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) {
    failLoading('following-videos', error)
  }

  const rows = data || []
  const videoIds = rows.map((row: any) => row.id)

  // Счётчики и свои лайки — иначе в ленте подписок кнопки показывали «—»
  const [stats, likesRes, savesRes] = await Promise.all([
    fetchVideoStatsWith(supabase, videoIds),
    supabase.from('video_likes').select('video_id').eq('user_id', user.id).in('video_id', videoIds),
    supabase.from('video_saves').select('video_id').eq('user_id', user.id).in('video_id', videoIds),
  ])

  const likedSet = new Set((likesRes.data || []).map((row) => row.video_id))
  const savedSet = new Set((savesRes.data || []).map((row) => row.video_id))

  return rows.map((row: any) => {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles
    const videoStats = stats.get(row.id) || { likes: 0, saves: 0, comments: 0 }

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
      likeCount: videoStats.likes,
      saveCount: videoStats.saves,
      commentCount: videoStats.comments,
      isLiked: likedSet.has(row.id),
      isSaved: savedSet.has(row.id),
      products: toFeedProducts(row.video_products),
    } as FeedItemData
  })
}

/** Счётчики автора для страницы профиля. */
export async function fetchAuthorStats(authorId: string): Promise<AuthorStats> {
  if (isDemoMode()) return DEMO_AUTHOR_STATS[authorId] ?? { followers: 0, following: 0, videos: 0 }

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
  // В демо подписок нет: кнопка показывает «Подписаться»
  if (isDemoMode()) return false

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
  if (isDemoMode()) return DEMO_USER.id

  const supabase = await createClient()
  if (!supabase) return null
  const { data: { user } } = await supabase.auth.getUser()
  return user?.id ?? null
}
