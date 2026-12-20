'use client'

import { createBrowserClient } from '@/lib/supabase/client'
import { isDemoMode } from '@/lib/demo/mode'
import { DEMO_COMMENTS, DEMO_USER } from '@/lib/demo/fixtures'
import type { Comment } from '@/types'

export async function fetchComments(videoId: string): Promise<Comment[]> {
  // Демо: показываем набор комментариев на первом видео
  if (isDemoMode()) {
    return DEMO_COMMENTS.filter((comment) => comment.video_id === videoId)
  }

  const supabase = createBrowserClient()
  if (!supabase) return []

  const { data, error } = await supabase
    .from('comments')
    .select(`
      id,
      video_id,
      user_id,
      text,
      created_at,
      profiles (display_name, avatar_url)
    `)
    .eq('video_id', videoId)
    .order('created_at', { ascending: true })
    .limit(100)

  if (error) {
    console.error('Fetch comments error:', error)
    return []
  }

  return (data || []).map((c: any) => ({
    id: c.id,
    video_id: c.video_id,
    user_id: c.user_id,
    text: c.text,
    created_at: c.created_at,
    profiles: c.profiles ? {
      id: c.user_id,
      display_name: c.profiles.display_name,
      avatar_url: c.profiles.avatar_url,
      bio: null,
      created_at: '',
      updated_at: '',
    } : undefined,
  }))
}

export async function postComment(videoId: string, text: string): Promise<Comment | null> {
  const trimmed = text.trim()
  if (trimmed.length === 0 || trimmed.length > 2000) return null

  // Демо: комментарий появляется в интерфейсе, но никуда не сохраняется
  if (isDemoMode()) {
    return {
      id: `demo-comment-${Date.now()}`,
      video_id: videoId,
      user_id: DEMO_USER.id,
      text: trimmed,
      created_at: new Date().toISOString(),
      profiles: {
        id: DEMO_USER.id,
        display_name: DEMO_USER.name,
        avatar_url: DEMO_USER.avatarUrl,
        bio: null,
        created_at: '',
        updated_at: '',
      },
    }
  }

  const supabase = createBrowserClient()
  if (!supabase) return null

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  const { data, error } = await supabase
    .from('comments')
    .insert({
      video_id: videoId,
      user_id: user.id,
      text: trimmed,
    })
    .select(`
      id,
      video_id,
      user_id,
      text,
      created_at,
      profiles (display_name, avatar_url)
    `)
    .single()

  if (error) {
    console.error('Post comment error:', error)
    return null
  }

  const profile = Array.isArray(data.profiles) ? data.profiles[0] : data.profiles

  return {
    id: data.id,
    video_id: data.video_id,
    user_id: data.user_id,
    text: data.text,
    created_at: data.created_at,
    profiles: profile ? {
      id: data.user_id,
      display_name: profile.display_name,
      avatar_url: profile.avatar_url,
      bio: null,
      created_at: '',
      updated_at: '',
    } : undefined,
  }
}

export async function deleteComment(commentId: string): Promise<boolean> {
  if (isDemoMode()) return true

  const supabase = createBrowserClient()
  if (!supabase) return false

  // `.select()` обязателен: RLS-фильтр может убрать строку из удаления,
  // и запрос завершится без ошибки, ничего не удалив. Пустой ответ = не удалили.
  const { data, error } = await supabase
    .from('comments')
    .delete()
    .eq('id', commentId)
    .select('id')

  if (error) {
    console.error('Delete comment error:', error)
    return false
  }

  return (data?.length ?? 0) > 0
}

export async function getUserProfile(): Promise<{ id: string; displayName: string } | null> {
  if (isDemoMode()) return { id: DEMO_USER.id, displayName: DEMO_USER.name }

  const supabase = createBrowserClient()
  if (!supabase) return null

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  return {
    id: user.id,
    displayName: user.user_metadata?.display_name || user.email?.split('@')[0] || 'Пользователь',
  }
}