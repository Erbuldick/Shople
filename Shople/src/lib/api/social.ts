'use client'

import { createBrowserClient } from '@/lib/supabase/client'
import { isDemoMode } from '@/lib/demo/mode'
import { DEMO_FEED } from '@/lib/demo/fixtures'

/**
 * Лайки и сохранения.
 *
 * В демо-режиме ничего не пишем в БД: возвращаем правдоподобный ответ,
 * чтобы интерфейс (счётчики, `aria-pressed`) вёл себя как в проде.
 */

/** Счётчики демо-видео — чтобы ответ выглядел как настоящий. */
function demoCount(videoId: string, field: 'likeCount' | 'saveCount'): number {
  const item = DEMO_FEED.find((video) => video.id === videoId)
  return (item?.[field] as number | undefined) ?? 0
}

export async function likeVideo(videoId: string): Promise<{ liked: boolean; count: number }> {
  if (isDemoMode()) {
    const current = DEMO_FEED.find((video) => video.id === videoId)?.isLiked ?? false
    return { liked: !current, count: demoCount(videoId, 'likeCount') + (current ? -1 : 1) }
  }

  const supabase = createBrowserClient()
  if (!supabase) throw new Error('Supabase not configured')

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  // Проверяем, есть ли уже лайк
  const { data: existing } = await supabase
    .from('video_likes')
    .select('id')
    .eq('video_id', videoId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (existing) {
    // Unlike
    const { error } = await supabase
      .from('video_likes')
      .delete()
      .eq('id', existing.id)

    if (error) throw new Error(error.message)

    const { count } = await supabase
      .from('video_likes')
      .select('*', { count: 'exact', head: true })
      .eq('video_id', videoId)

    return { liked: false, count: count || 0 }
  } else {
    // Like
    const { error } = await supabase
      .from('video_likes')
      .insert({ video_id: videoId, user_id: user.id })

    if (error) throw new Error(error.message)

    const { count } = await supabase
      .from('video_likes')
      .select('*', { count: 'exact', head: true })
      .eq('video_id', videoId)

    return { liked: true, count: count || 0 }
  }
}

export async function saveVideo(videoId: string): Promise<{ saved: boolean; count: number }> {
  if (isDemoMode()) {
    const current = DEMO_FEED.find((video) => video.id === videoId)?.isSaved ?? false
    return { saved: !current, count: demoCount(videoId, 'saveCount') + (current ? -1 : 1) }
  }

  const supabase = createBrowserClient()
  if (!supabase) throw new Error('Supabase not configured')

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')

  const { data: existing } = await supabase
    .from('video_saves')
    .select('id')
    .eq('video_id', videoId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (existing) {
    const { error } = await supabase
      .from('video_saves')
      .delete()
      .eq('id', existing.id)

    if (error) throw new Error(error.message)

    const { count } = await supabase
      .from('video_saves')
      .select('*', { count: 'exact', head: true })
      .eq('video_id', videoId)

    return { saved: false, count: count || 0 }
  } else {
    const { error } = await supabase
      .from('video_saves')
      .insert({ video_id: videoId, user_id: user.id })

    if (error) throw new Error(error.message)

    const { count } = await supabase
      .from('video_saves')
      .select('*', { count: 'exact', head: true })
      .eq('video_id', videoId)

    return { saved: true, count: count || 0 }
  }
}
