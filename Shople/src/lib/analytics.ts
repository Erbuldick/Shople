import { createClient } from '@/lib/supabase/client'

import type { EventType } from '@/types'

export async function trackEvent(
  videoId: string,
  eventType: EventType,
  productId?: string
) {
  const supabase = createClient()
  if (!supabase) {
    console.warn('Supabase not configured — analytics skipped')
    return
  }

  // Write-only insert: НЕ вызываем .select(), иначе PostgREST требует
  // SELECT-право, которого у video_events намеренно нет.
  const payload: Record<string, unknown> = {
    video_id: videoId,
    event_type: eventType,
  }

  if (productId) payload.product_id = productId

  const { error } = await supabase.from('video_events').insert(payload)

  // Если колонки product_id ещё нет (миграция 009 не применена),
  // повторяем без неё — аналитика не должна теряться
  if (error && productId) {
    const { error: retryError } = await supabase
      .from('video_events')
      .insert({ video_id: videoId, event_type: eventType })

    if (retryError) {
      console.warn('Analytics track skipped:', retryError.message)
    }
    return
  }

  if (error) {
    console.warn('Analytics track skipped:', error.message)
  }
}
