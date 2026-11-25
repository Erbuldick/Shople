'use client'

import { createBrowserClient } from '@/lib/supabase/client'

export interface FollowResult {
  following: boolean
  followers: number
}

/** Подписаться на автора. */
export async function followAuthor(authorId: string): Promise<FollowResult> {
  const supabase = createBrowserClient()
  if (!supabase) throw new Error('Supabase not configured')

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  if (user.id === authorId) throw new Error('Cannot follow yourself')

  const { error } = await supabase
    .from('follows')
    .insert({ follower_id: user.id, following_id: authorId })

  // 23505 = уже подписан — не считаем ошибкой
  if (error && error.code !== '23505') throw new Error(error.message)

  const { count } = await supabase
    .from('follows')
    .select('*', { count: 'exact', head: true })
    .eq('following_id', authorId)

  return { following: true, followers: count ?? 0 }
}

/** Отписаться от автора. */
export async function unfollowAuthor(authorId: string): Promise<FollowResult> {
  const supabase = createBrowserClient()
  if (!supabase) throw new Error('Supabase not configured')

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', user.id)
    .eq('following_id', authorId)

  if (error) throw new Error(error.message)

  const { count } = await supabase
    .from('follows')
    .select('*', { count: 'exact', head: true })
    .eq('following_id', authorId)

  return { following: false, followers: count ?? 0 }
}

/** Подписан ли текущий пользователь на автора. */
export async function isFollowing(authorId: string): Promise<boolean> {
  const supabase = createBrowserClient()
  if (!supabase) return false

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false

  const { data } = await supabase
    .from('follows')
    .select('follower_id')
    .eq('follower_id', user.id)
    .eq('following_id', authorId)
    .maybeSingle()

  return !!data
}
