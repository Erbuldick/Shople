'use client'

import { useEffect, useState } from 'react'
import { loadClientUserId, resetClientUserIdCache } from '@/lib/auth/client-session'

/**
 * Возвращает id текущего пользователя (или null для гостя).
 * Используется, чтобы не показывать «Подписаться» на собственных видео.
 *
 * Сам кеш живёт в `lib/auth/client-session`: он нужен не только хуку,
 * но и проверкам перед лайком/сохранением/комментарием.
 */
export function useCurrentUserId(): { userId: string | null; ready: boolean } {
  const [userId, setUserId] = useState<string | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    loadClientUserId().then((id) => {
      if (!alive) return
      setUserId(id)
      setReady(true)
    })
    return () => {
      alive = false
    }
  }, [])

  return { userId, ready }
}

/** Сбросить кеш (после входа/выхода). */
export const resetCurrentUserCache = resetClientUserIdCache
