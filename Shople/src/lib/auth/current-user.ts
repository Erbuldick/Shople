import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { isDemoMode } from '@/lib/demo/mode'
import { DEMO_USER } from '@/lib/demo/fixtures'

export interface CurrentUser {
  id: string
  email: string | null
  name: string
  username: string | null
  avatarUrl: string | null
}

/**
 * Текущий пользователь + профиль.
 * Обёрнут в React `cache()`: в рамках одного запроса выполняется один раз,
 * даже если вызывается из layout, страницы и компонентов.
 *
 * В демо-режиме возвращает фиксированного автора: приложение открывается
 * без входа, а Supabase не опрашивается.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  if (isDemoMode()) return DEMO_USER

  const supabase = await createClient()
  if (!supabase) return null

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) return null

    const { data: profile } = await supabase
      .from('profiles')
      .select('display_name, username, avatar_url')
      .eq('id', user.id)
      .maybeSingle()

    return {
      id: user.id,
      email: user.email ?? null,
      name:
        profile?.display_name ||
        (user.user_metadata?.display_name as string | undefined) ||
        user.email?.split('@')[0] ||
        'Пользователь',
      username: profile?.username ?? null,
      avatarUrl: profile?.avatar_url ?? null,
    }
  } catch (error) {
    console.warn('getCurrentUser failed:', error)
    return null
  }
})

/** Только id — для запросов, где нужен лишь фильтр по пользователю. */
export const getCurrentUserId = cache(async (): Promise<string | null> => {
  const user = await getCurrentUser()
  return user?.id ?? null
})
