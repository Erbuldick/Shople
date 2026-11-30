'use client'

import { createBrowserClient } from '@/lib/supabase/client'
import type { Comment } from '@/types'

export async function fetchComments(videoId: string): Promise<Comment[]> {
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
  const supabase = createBrowserClient()
  if (!supabase) return null

  // Валидация до отправки (дублируется CHECK-ом в БД)
  const trimmed = text.trim()
  if (trimmed.length === 0 || trimmed.length > 2000) return null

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
  const supabase = createBrowserClient()
  if (!supabase) return null

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null

  return {
    id: user.id,
    displayName: user.user_metadata?.display_name || user.email?.split('@')[0] || 'Пользователь',
  }
}