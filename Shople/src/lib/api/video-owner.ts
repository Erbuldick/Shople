import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

/**
 * Проверка «видео принадлежит вызывающему» для маршрутов редактирования.
 *
 * Чужое и несуществующее видео не различаем: иначе по коду ответа можно
 * перебирать id. RLS — вторая линия защиты, но понятный код ответа
 * (401/404) отдаём сами, до запроса на изменение.
 */
export type OwnVideoResult =
  | { ok: true; supabase: SupabaseClient; userId: string }
  | { ok: false; status: 401 | 404 | 500 }

export async function requireOwnVideo(videoId: string): Promise<OwnVideoResult> {
  const supabase = await createClient()
  if (!supabase) return { ok: false, status: 500 }

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, status: 401 }

  const { data: video } = await supabase
    .from('videos')
    .select('creator_id')
    .eq('id', videoId)
    .maybeSingle()

  if (!video || video.creator_id !== user.id) return { ok: false, status: 404 }

  return { ok: true, supabase, userId: user.id }
}
