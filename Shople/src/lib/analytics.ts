import { createClient } from '@/lib/supabase/client'

import type { EventType } from '@/types'

export async function trackEvent(videoId: string, eventType: EventType) {
  const supabase = createClient()
  if (!supabase) {
    console.warn('Supabase not configured — analytics skipped')
    return
  }

  // Write-only insert: НЕ вызываем .select(), иначе PostgREST требует
  // SELECT-право, которого у video_events намеренно нет.
  const { error } = await supabase
    .from('video_events')
    .insert({ video_id: videoId, event_type: eventType })

  if (error) {
    // Аналитика не должна ломать UX — только предупреждение
    console.warn('Analytics track skipped:', error.message)
  }
}
