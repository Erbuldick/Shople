import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { fetchAuthEvents } from '@/lib/api/auth-events-data'
import { isDemoMode } from '@/lib/demo/mode'
import { DEMO_AUTH_EVENTS } from '@/lib/demo/fixtures'
import { publicError } from '@/lib/sanitize-error'

export const runtime = 'nodejs'

/**
 * GET /api/auth/events — история входов текущего пользователя.
 *
 * Отдельный маршрут, а не серверный компонент: страница настроек клиентская
 * и обновляет историю без перезагрузки. RLS отдаёт только свои строки,
 * поэтому id пользователя в запросе не нужен и не принимается.
 */
export async function GET() {
  // Демо: сессии нет, отдаём подготовленную историю
  if (isDemoMode()) {
    return NextResponse.json({ events: DEMO_AUTH_EVENTS })
  }

  const supabase = await createClient()
  if (!supabase) {
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: publicError('unauthorized') }, { status: 401 })
  }

  try {
    const events = await fetchAuthEvents(20)
    return NextResponse.json({ events })
  } catch (error) {
    console.warn('auth events load failed:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }
}
