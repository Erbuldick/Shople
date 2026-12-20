'use client'

import { createBrowserClient } from '@/lib/supabase/client'
import { isDemoMode } from '@/lib/demo/mode'
import { DEMO_USER } from '@/lib/demo/fixtures'

/**
 * Текущий пользователь на клиенте: кеш на уровне модуля, один запрос
 * на всю страницу. Раньше кеш жил в `useCurrentUserId`, а проверка
 * «нужно ли перенаправить на вход» была скопирована в четырёх
 * компонентах — теперь источник один.
 */

let cachedUserId: string | null | undefined
let inFlight: Promise<string | null> | null = null

export async function loadClientUserId(): Promise<string | null> {
  // Демо: клиентские проверки «свой ли это профиль» должны видеть автора
  if (isDemoMode()) return DEMO_USER.id

  if (cachedUserId !== undefined) return cachedUserId

  if (!inFlight) {
    inFlight = (async () => {
      const supabase = createBrowserClient()
      if (!supabase) return null
      const {
        data: { user },
      } = await supabase.auth.getUser()
      return user?.id ?? null
    })()
  }

  const id = await inFlight
  cachedUserId = id
  return id
}

export function getCachedClientUserId(): string | null | undefined {
  return cachedUserId
}

export function isClientUserIdCached(): boolean {
  return cachedUserId !== undefined
}

export function resetClientUserIdCache(): void {
  cachedUserId = undefined
  inFlight = null
}

/** Ссылка на вход с возвратом на текущую страницу. */
export function loginUrl(redirectPath?: string): string {
  const path =
    redirectPath ??
    (typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/')
  return `/login?redirect=${encodeURIComponent(path)}`
}

export function redirectToLogin(redirectPath?: string): void {
  if (typeof window === 'undefined') return
  window.location.href = loginUrl(redirectPath)
}

/**
 * true — пользователь есть. false — гостя уже отправили на вход.
 * Второй аргумент не нужен: вызывающему коду достаточно проверить результат.
 */
export async function requireUser(redirectPath?: string): Promise<boolean> {
  const userId = await loadClientUserId()
  if (userId) return true

  redirectToLogin(redirectPath)
  return false
}
