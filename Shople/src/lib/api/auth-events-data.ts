import { createClient } from '@/lib/supabase/server'
import { isDemoMode } from '@/lib/demo/mode'
import { DEMO_AUTH_EVENTS } from '@/lib/demo/fixtures'
import { failLoading } from './errors'
import { describeAuthEvent, mapAuthEvents, type AuthEvent } from './auth-events'

export type { AuthEvent }

const EVENT_LIMIT = 20

/**
 * История входов текущего пользователя (только данные).
 *
 * Живёт отдельно от чистых форматтеров (`auth-events.ts`): этот модуль тянет
 * `next/headers`, поэтому его могут импортировать только серверные маршруты,
 * а не клиентские компоненты.
 */
export async function fetchAuthEvents(limit = EVENT_LIMIT): Promise<AuthEvent[]> {
  if (isDemoMode()) return DEMO_AUTH_EVENTS.slice(0, limit)

  const supabase = await createClient()
  if (!supabase) return []

  const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(Math.floor(limit), 1), 100) : EVENT_LIMIT

  const { data, error } = await supabase
    .from('auth_events')
    .select('id, event_type, success, reason, ip, user_agent, created_at')
    .order('created_at', { ascending: false })
    .limit(safeLimit)

  if (error) throw failLoading('auth-events', error.message)

  return mapAuthEvents(data)
}

export { describeAuthEvent }
