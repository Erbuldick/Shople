import { createClient } from '@/lib/supabase/client'

import type { EventType } from '@/types'

export async function trackEvent(videoId: string, eventType: EventType) {
  const supabase = createClient()
  if (!supabase) {
    console.warn('Supabase not configured — analytics skipped')
    return
  }

  // Write-only insert, no select
  await supabase
    .from('video_events')
    .insert({
      video_id: videoId,
      event_type: eventType,
    })
    .select()
    .then(({ error }) => {
      if (error) {
        console.error('Analytics track error:', error)
      }
    })
}
