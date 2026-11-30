'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { likeVideo, saveVideo } from '@/lib/api/social'
import { requireUser } from '@/lib/auth/client-session'
import { trackEvent } from '@/lib/analytics'

/**
 * Лайк и сохранение одного видео.
 *
 * Логика была скопирована в `FeedItem`, `VideoActions` и `PublicVideoPage`,
 * причём по-разному: где-то оптимистично, где-то нет, где-то без отката при
 * ошибке. Здесь одна реализация:
 *
 * - оптимистичное переключение и откат при ошибке,
 * - запрос не уходит дважды (блокировка до первого await),
 * - ответ по покинутому видео не перезаписывает состояние нового
 *   (панель не перемонтируется при листании, и раньше лайк видео A
 *   «прилетал» в счётчик видео B).
 */

export interface VideoReactionsInput {
  id: string
  likeCount?: number
  saveCount?: number
  isLiked?: boolean
  isSaved?: boolean
}

export interface VideoReactions {
  liked: boolean
  saved: boolean
  likeCount: number
  saveCount: number
  toggleLike: () => Promise<void>
  toggleSave: () => Promise<void>
}

interface ReactionsState {
  liked: boolean
  saved: boolean
  likeCount: number
  saveCount: number
}

export function useVideoReactions(input: VideoReactionsInput): VideoReactions {
  const {
    id,
    likeCount: initialLikeCount = 0,
    saveCount: initialSaveCount = 0,
    isLiked: initialIsLiked = false,
    isSaved: initialIsSaved = false,
  } = input

  const [state, setState] = useState<ReactionsState>(() => ({
    liked: initialIsLiked,
    saved: initialIsSaved,
    likeCount: initialLikeCount,
    saveCount: initialSaveCount,
  }))

  // Актуальные значения для асинхронных колбэков (без пересоздания функций)
  const stateRef = useRef(state)
  const itemIdRef = useRef(id)
  const likePendingRef = useRef(false)
  const savePendingRef = useRef(false)

  stateRef.current = state

  useEffect(() => {
    itemIdRef.current = id
  }, [id])

  // Данные нового видео (после листания или router.refresh()) — источник истины
  useEffect(() => {
    setState({
      liked: initialIsLiked,
      saved: initialIsSaved,
      likeCount: initialLikeCount,
      saveCount: initialSaveCount,
    })
  }, [id, initialIsLiked, initialIsSaved, initialLikeCount, initialSaveCount])

  const toggleLike = useCallback(async () => {
    if (likePendingRef.current) return
    likePendingRef.current = true

    const targetId = itemIdRef.current
    // Решение фиксируем до запроса: к моменту ответа пользователь уже мог
    // перелистнуть, и тогда «нравится/не нравится» относится к другому видео
    const optimistic = !stateRef.current.liked
    const delta = optimistic ? 1 : -1

    if (!(await requireUser())) {
      likePendingRef.current = false
      return
    }

    if (itemIdRef.current === targetId) {
      setState((prev) => ({
        ...prev,
        liked: optimistic,
        likeCount: Math.max(0, prev.likeCount + delta),
      }))
    }

    try {
      const result = await likeVideo(targetId)
      if (itemIdRef.current !== targetId) return

      setState((prev) => ({ ...prev, liked: result.liked, likeCount: result.count }))
      if (result.liked) trackEvent(targetId, 'video_liked')
    } catch (error) {
      if (itemIdRef.current === targetId) {
        setState((prev) => ({
          ...prev,
          liked: !optimistic,
          likeCount: Math.max(0, prev.likeCount - delta),
        }))
      }
      console.error('Like error:', error instanceof Error ? error.message : error)
    } finally {
      likePendingRef.current = false
    }
  }, [])

  const toggleSave = useCallback(async () => {
    if (savePendingRef.current) return
    savePendingRef.current = true

    const targetId = itemIdRef.current
    const optimistic = !stateRef.current.saved
    const delta = optimistic ? 1 : -1

    if (!(await requireUser())) {
      savePendingRef.current = false
      return
    }

    if (itemIdRef.current === targetId) {
      setState((prev) => ({
        ...prev,
        saved: optimistic,
        saveCount: Math.max(0, prev.saveCount + delta),
      }))
    }

    try {
      const result = await saveVideo(targetId)
      if (itemIdRef.current !== targetId) return

      setState((prev) => ({ ...prev, saved: result.saved, saveCount: result.count }))
      if (result.saved) trackEvent(targetId, 'video_saved')
    } catch (error) {
      if (itemIdRef.current === targetId) {
        setState((prev) => ({
          ...prev,
          saved: !optimistic,
          saveCount: Math.max(0, prev.saveCount - delta),
        }))
      }
      console.error('Save error:', error instanceof Error ? error.message : error)
    } finally {
      savePendingRef.current = false
    }
  }, [])

  return { ...state, toggleLike, toggleSave }
}
