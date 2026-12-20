'use client'

import { createBrowserClient } from '@/lib/supabase/client'
import { isDemoMode } from '@/lib/demo/mode'

const STORAGE_KEY = 'shople:viewed_videos'
// Дедупликация в памяти вкладки
const viewedThisSession = new Set<string>()

function readViewed(): string[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as string[]) : []
  } catch {
    return []
  }
}

function markViewed(videoId: string) {
  viewedThisSession.add(videoId)
  try {
    const list = readViewed()
    if (!list.includes(videoId)) {
      list.push(videoId)
      // Ограничиваем размер, чтобы не рос бесконечно
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(-200)))
    }
  } catch {
    // sessionStorage может быть недоступен
  }
}

/**
 * Учитывает просмотр видео. Один раз на видео за вкладку-сессию.
 * Счётчик увеличивается через RPC: прямым UPDATE гость писать не может.
 */
export async function registerView(videoId: string): Promise<void> {
  if (!videoId) return
  // Демо: счётчики фиксированные, писать некуда
  if (isDemoMode()) return
  if (viewedThisSession.has(videoId)) return
  if (readViewed().includes(videoId)) return

  const supabase = createBrowserClient()
  if (!supabase) return

  // Отмечаем заранее, чтобы параллельные вызовы не задвоили
  markViewed(videoId)

  const { error } = await supabase.rpc('increment_video_view', { p_video_id: videoId })

  if (error) {
    console.warn('View increment skipped:', error.message)
  }
}
