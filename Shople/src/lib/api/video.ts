import { createClient } from '@/lib/supabase/server'
import { mapVideoProducts } from '@/lib/video-mapping'
import { isDemoMode } from '@/lib/demo/mode'
import { DEMO_PUBLIC_VIDEOS } from '@/lib/demo/fixtures'
import { failLoading } from './errors'

export interface PublicVideoProduct {
  id: string
  title: string
  price: string | null
  /** Числовая цена — для структурированных данных (`offers.price`). */
  priceValue: number | null
  imageUrl: string | null
  deeplink: string | null
  /** Партнёрская короткая ссылка (Mobzio). */
  affiliateUrl: string | null
  marketplace: string | null
  productId: string | null
}

export interface PublicVideo {
  id: string
  title: string
  description: string | null
  hlsUrl: string | null
  thumbnailUrl: string | null
  eridToken: string | null
  status: 'draft' | 'processing' | 'published' | 'rejected'
  viewCount: number
  createdAt: string
  authorId: string | null
  authorName: string | null
  authorUsername: string | null
  authorAvatar: string | null
  likeCount: number
  saveCount: number
  commentCount: number
  isLiked: boolean
  isSaved: boolean
  isOwn: boolean
  products: PublicVideoProduct[]
}

/**
 * Загружает видео для публичной страницы.
 * Возвращает null, если видео нет или оно недоступно зрителю
 * (черновик виден только автору).
 */
export async function fetchPublicVideo(id: string): Promise<PublicVideo | null> {
  // Демо: видео и товары приходят из фикстур, БД не опрашивается
  if (isDemoMode()) {
    return DEMO_PUBLIC_VIDEOS.find((video) => video.id === id) ?? null
  }

  const supabase = await createClient()
  if (!supabase) return null

  const { data, error } = await supabase
    .from('videos')
    .select(`
      id,
      title,
      description,
      hls_url,
      thumbnail_url,
      erid_token,
      status,
      view_count,
      created_at,
      creator_id,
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
    .eq('id', id)
    .maybeSingle()

  if (error) {
    // Сбой БД — не «видео не найдено»: 404 показываем только когда записи нет
    failLoading('public-video', error)
  }

  if (!data) return null

  const { data: { user } } = await supabase.auth.getUser()
  const isOwn = !!user && user.id === data.creator_id

  // Черновики и отклонённые не показываем посторонним
  if (data.status !== 'published' && !isOwn) return null

  const [likes, saves, comments, myLike, mySave] = await Promise.all([
    supabase.from('video_likes').select('*', { count: 'exact', head: true }).eq('video_id', id),
    supabase.from('video_saves').select('*', { count: 'exact', head: true }).eq('video_id', id),
    supabase.from('comments').select('*', { count: 'exact', head: true }).eq('video_id', id),
    user
      ? supabase.from('video_likes').select('id').eq('video_id', id).eq('user_id', user.id).maybeSingle()
      : Promise.resolve({ data: null }),
    user
      ? supabase.from('video_saves').select('id').eq('video_id', id).eq('user_id', user.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const profile = Array.isArray(data.profiles) ? data.profiles[0] : data.profiles

  const products: PublicVideoProduct[] = mapVideoProducts(
    (data.video_products as any[]) || []
  ).map((p) => ({
    id: p.id,
    title: p.title,
    price: p.priceLabel || null,
    priceValue: p.priceValue,
    imageUrl: p.imageUrl,
    deeplink: p.deeplink,
    affiliateUrl: p.affiliateUrl,
    marketplace: p.marketplace,
    productId: p.productId,
  }))

  return {
    id: data.id,
    title: data.title,
    description: data.description ?? null,
    hlsUrl: data.hls_url ?? null,
    thumbnailUrl: data.thumbnail_url ?? null,
    eridToken: data.erid_token ?? null,
    status: data.status,
    viewCount: Number(data.view_count ?? 0),
    createdAt: data.created_at,
    authorId: data.creator_id ?? null,
    authorName: profile?.display_name ?? null,
    authorUsername: profile?.username ?? null,
    authorAvatar: profile?.avatar_url ?? null,
    likeCount: likes.count ?? 0,
    saveCount: saves.count ?? 0,
    commentCount: comments.count ?? 0,
    isLiked: !!(myLike as any)?.data,
    isSaved: !!(mySave as any)?.data,
    isOwn,
    products,
  }
}
