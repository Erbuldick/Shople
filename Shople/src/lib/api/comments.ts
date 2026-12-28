'use client'

import { createBrowserClient } from '@/lib/supabase/client'
import { mapCommentRow } from '@/lib/comment-map'
import type { Comment } from '@/types'

const FETCH_TIMEOUT_MS = 10_000

export async function fetchComments(videoId: string): Promise<Comment[]> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

  try {
    // Свой API, а не браузерный Supabase: на телефоне клиент мог
    // зависнуть на сессии, и панель так и оставалась на «Загрузка…».
    const res = await fetch(`/api/videos/${encodeURIComponent(videoId)}/comments`, {
      signal: controller.signal,
    })
    if (!res.ok) {
      throw new Error(`comments ${res.status}`)
    }
    const data = (await res.json()) as Comment[]
    return Array.isArray(data) ? data : []
  } finally {
    clearTimeout(timer)
  }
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

  return mapCommentRow(data)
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