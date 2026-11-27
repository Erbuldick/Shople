import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

export interface VideoStats {
  likes: number
  saves: number
  comments: number
}

export const EMPTY_STATS: VideoStats = { likes: 0, saves: 0, comments: 0 }

interface StatsRow {
  video_id: string
  likes: number | string | null
  saves: number | string | null
  comments: number | string | null
}

/** Чистое преобразование строк RPC → Map. Вынесено для тестов. */
export function mapStatsRows(rows: StatsRow[] | null | undefined): Map<string, VideoStats> {
  const map = new Map<string, VideoStats>()
  if (!rows) return map

  for (const row of rows) {
    if (!row?.video_id) continue
    map.set(row.video_id, {
      likes: Number(row.likes ?? 0) || 0,
      saves: Number(row.saves ?? 0) || 0,
      comments: Number(row.comments ?? 0) || 0,
    })
  }

  return map
}

/**
 * Один RPC-вызов вместо трёх запросов с агрегатами.
 * При отсутствии функции (миграция не применена) возвращает пустую карту —
 * лента продолжает работать с нулевыми счётчиками.
 */
export async function fetchVideoStats(videoIds: string[]): Promise<Map<string, VideoStats>> {
  const supabase = await createClient()
  return fetchVideoStatsWith(supabase, videoIds)
}

/** Версия с переданным клиентом — используется внутри кешируемой выборки. */
export async function fetchVideoStatsWith(
  supabase: SupabaseClient | null,
  videoIds: string[]
): Promise<Map<string, VideoStats>> {
  if (!videoIds.length || !supabase) return new Map()

  try {
    const { data, error } = await supabase.rpc('get_video_stats', {
      p_video_ids: videoIds,
    })

    if (error) {
      console.warn('get_video_stats failed:', error.message)
      return new Map()
    }

    return mapStatsRows(data as StatsRow[])
  } catch (e) {
    console.warn('get_video_stats threw:', e)
    return new Map()
  }
}
