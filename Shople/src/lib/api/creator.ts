import { createClient } from '@/lib/supabase/server'
import { isDemoMode } from '@/lib/demo/mode'
import {
  DEMO_CREATOR_STATS,
  DEMO_MY_VIDEOS,
  DEMO_SAVED_VIDEOS,
} from '@/lib/demo/fixtures'
import { failLoading } from './errors'

export interface CreatorStats {
  totalViews: number
  totalClicks: number
  videoCount: number
  conversion: number
}

export interface MyVideo {
  id: string
  title: string
  description: string | null
  status: 'draft' | 'processing' | 'published' | 'rejected'
  rejection_reason: string | null
  category: string | null
  hls_url: string | null
  thumbnail_url: string | null
  view_count: number
  created_at: string
  updated_at: string
}

export interface SavedVideo {
  videoId: string
  title: string
  authorName: string | null
  authorId: string | null
  thumbnailUrl: string | null
  hlsUrl: string | null
  savedAt: string
}

const EMPTY_STATS: CreatorStats = {
  totalViews: 0,
  totalClicks: 0,
  videoCount: 0,
  conversion: 0,
}

/** Агрегаты по видео текущего автора через RPC (video_events остаётся write-only). */
export async function fetchCreatorStats(): Promise<CreatorStats> {
  if (isDemoMode()) return DEMO_CREATOR_STATS

  const supabase = await createClient()
  if (!supabase) return EMPTY_STATS

  const { data, error } = await supabase.rpc('get_creator_stats')

  if (error) {
    // Функция не создана или нет прав — не роняем дашборд
    console.warn('get_creator_stats unavailable:', error.message)
    return EMPTY_STATS
  }

  const row = Array.isArray(data) ? data[0] : data
  if (!row) return EMPTY_STATS

  return {
    totalViews: Number(row.total_views ?? 0),
    totalClicks: Number(row.total_clicks ?? 0),
    videoCount: Number(row.video_count ?? 0),
    conversion: Number(row.conversion ?? 0),
  }
}

/** Видео текущего автора (все статусы). */
export async function fetchMyVideos(): Promise<MyVideo[]> {
  if (isDemoMode()) return DEMO_MY_VIDEOS

  const supabase = await createClient()
  if (!supabase) return []

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const { data, error } = await supabase
    .from('videos')
    .select('id, title, description, status, rejection_reason, category, hls_url, thumbnail_url, view_count, created_at, updated_at')
    .eq('creator_id', user.id)
    .order('created_at', { ascending: false })

  if (error) {
    failLoading('my-videos', error)
  }

  return (data || []) as MyVideo[]
}

/** Сохранённые видео текущего пользователя. */
export async function fetchSavedVideos(): Promise<SavedVideo[]> {
  if (isDemoMode()) return DEMO_SAVED_VIDEOS

  const supabase = await createClient()
  if (!supabase) return []

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const { data, error } = await supabase
    .from('video_saves')
    .select(`
      created_at,
      videos (
        id,
        title,
        thumbnail_url,
        hls_url,
        creator_id,
        profiles (display_name)
      )
    `)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  if (error) {
    failLoading('saved-videos', error)
  }

  return (data || [])
    .map((row: any) => {
      const v = row.videos
      if (!v) return null
      const profile = Array.isArray(v.profiles) ? v.profiles[0] : v.profiles
      return {
        videoId: v.id,
        title: v.title,
        authorName: profile?.display_name ?? null,
        authorId: v.creator_id ?? null,
        thumbnailUrl: v.thumbnail_url ?? null,
        hlsUrl: v.hls_url ?? null,
        savedAt: row.created_at,
      } as SavedVideo
    })
    .filter((v: SavedVideo | null): v is SavedVideo => v !== null)
}

/** Последние N видео автора — для дашборда. */
export async function fetchLatestVideos(limit = 3): Promise<MyVideo[]> {
  const all = await fetchMyVideos()
  return all.slice(0, limit)
}
