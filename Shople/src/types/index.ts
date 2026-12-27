export interface Profile {
  id: string
  display_name: string | null
  avatar_url: string | null
  bio: string | null
  created_at: string
  updated_at: string
}

export interface Video {
  id: string
  creator_id: string
  title: string
  vdohide_video_id: string | null
  hls_url: string | null
  thumbnail_url: string | null
  status: 'draft' | 'processing' | 'published' | 'rejected'
  erid_token: string | null
  created_at: string
  updated_at: string
  profiles?: Profile
}

export type Marketplace = 'wb' | 'ozon' | 'yandex' | 'kaspi'

export interface Product {
  id: string
  marketplace: Marketplace
  product_id: string
  title: string
  price: number | null
  image_url: string | null
  deeplink: string | null
  created_at: string
}

export interface VideoProduct {
  video_id: string
  product_id: string
  products?: Product
}

export type EventType = 'video_started' | 'video_completed' | 'product_clicked' | 'video_liked' | 'video_saved' | 'video_shared'

export interface VideoEvent {
  id: string
  video_id: string
  event_type: EventType
  created_at: string
}

export interface VideoLike {
  id: string
  video_id: string
  user_id: string
  created_at: string
}

export interface Comment {
  id: string
  video_id: string
  user_id: string
  text: string
  created_at: string
  profiles?: Profile
}

export interface FeedProduct {
  id: string
  title: string
  price: string
  imageUrl: string
  deeplink: string
  /** Партнёрская короткая ссылка (Mobzio): приоритетнее `deeplink`. */
  affiliateUrl?: string
  marketplace?: Marketplace
  productId?: string
}

export interface FeedItemData {
  id: string
  hlsUrl: string | null
  thumbnailUrl?: string | null
  title: string
  description?: string | null
  eridToken?: string | null
  authorName?: string | null
  authorUsername?: string | null
  authorAvatar?: string | null
  authorId?: string | null
  viewCount?: number | null
  likeCount?: number
  saveCount?: number
  commentCount?: number
  isLiked?: boolean
  isSaved?: boolean
  /** Все товары видео, отсортированы по position */
  products?: FeedProduct[]
}
