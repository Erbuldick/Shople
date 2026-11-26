'use client'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'

// Кеш на уровне модуля: один запрос на всю страницу, а не на каждую карточку
let cachedUserId: string | null | undefined
let inFlight: Promise<string | null> | null = null

async function loadCurrentUserId(): Promise<string | null> {
  if (cachedUserId !== undefined) return cachedUserId

  if (!inFlight) {
    inFlight = (async () => {
      const supabase = createBrowserClient()
      if (!supabase) return null
      const { data: { user } } = await supabase.auth.getUser()
      return user?.id ?? null
    })()
  }

  const id = await inFlight
  cachedUserId = id
  return id
}

/**
 * Возвращает id текущего пользователя (или null для гостя).
 * Используется, чтобы не показывать «Подписаться» на собственных видео.
 */
export function useCurrentUserId(): { userId: string | null; ready: boolean } {
  const [userId, setUserId] = useState<string | null>(cachedUserId ?? null)
  const [ready, setReady] = useState(cachedUserId !== undefined)

  useEffect(() => {
    let alive = true
    loadCurrentUserId().then((id) => {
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
export function resetCurrentUserCache() {
  cachedUserId = undefined
  inFlight = null
}
