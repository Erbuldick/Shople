'use client'

import { createBrowserClient } from '@/lib/supabase/client'

export async function likeVideo(videoId: string): Promise<{ liked: boolean; count: number }> {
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