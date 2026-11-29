'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import ActionRail from './ActionRail'
import { trackEvent } from '@/lib/analytics'
import { likeVideo, saveVideo } from '@/lib/api/social'
import { createBrowserClient } from '@/lib/supabase/client'

export interface VideoActionsItem {
  id: string
  likeCount: number
  saveCount: number
  isLiked: boolean
  isSaved: boolean
}

interface VideoActionsProps {
  item: VideoActionsItem
  commentCount: number
  muted: boolean
  onToggleMute: () => void
  onShare: (videoId: string) => void
  onReport: (videoId: string) => void
  onComments: () => void
  onPrev?: () => void
  onNext?: () => void
  canPrev?: boolean
  canNext?: boolean
}

/**
 * Столбец кнопок рядом с видео (справа от «экрана телефона»).
 * Держит состояние лайка/сохранения активного видео.
 * Родитель задаёт `key={item.id}`, поэтому при листании состояние сбрасывается.
 */
export default function VideoActions({
  item,
  commentCount,
  muted,
  onToggleMute,
  onShare,
  onReport,
  onComments,
  onPrev,
  onNext,
  canPrev = false,
  canNext = false,
}: VideoActionsProps) {
  const [liked, setLiked] = useState(item.isLiked)
  const [saved, setSaved] = useState(item.isSaved)
  const [likeCount, setLikeCount] = useState(item.likeCount)
  const [saveCount, setSaveCount] = useState(item.saveCount)

  const likePendingRef = useRef(false)
  const savePendingRef = useRef(false)

  // При листании компонент НЕ перемонтируется (иначе картинки и панель мигают),
  // поэтому состояние синхронизируем вручную с данными нового видео.
  useEffect(() => {
    setLiked(item.isLiked)
    setSaved(item.isSaved)
    setLikeCount(item.likeCount)
    setSaveCount(item.saveCount)
  }, [item.id, item.isLiked, item.isSaved, item.likeCount, item.saveCount])

  const requireAuth = useCallback(async (): Promise<boolean> => {
    const supabase = createBrowserClient()
    const {
      data: { user },
    } = (await supabase?.auth.getUser()) || { data: { user: null } }
    if (!user) {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`
      return false
    }
    return true
  }, [])

  const handleLike = useCallback(
    async (videoId: string) => {
      // Блокировку ставим ДО любого await: иначе несколько кликов успевают
      // пройти проверку, пока идёт запрос авторизации
      if (likePendingRef.current) return
      likePendingRef.current = true

      if (!(await requireAuth())) {
        likePendingRef.current = false
        return
      }

      const optimistic = !liked
      setLiked(optimistic)
      setLikeCount((prev) => (optimistic ? prev + 1 : Math.max(0, prev - 1)))

      try {
        const result = await likeVideo(videoId)
        setLiked(result.liked)
        setLikeCount(result.count)
        if (result.liked) trackEvent(videoId, 'video_liked')
      } catch (err) {
        setLiked(!optimistic)
        setLikeCount((prev) => (optimistic ? Math.max(0, prev - 1) : prev + 1))
        console.error('Like error:', err instanceof Error ? err.message : err)
      } finally {
        likePendingRef.current = false
      }
    },
    [liked, requireAuth]
  )

  const handleSave = useCallback(
    async (videoId: string) => {
      if (savePendingRef.current) return
      savePendingRef.current = true

      if (!(await requireAuth())) {
        savePendingRef.current = false
        return
      }

      const optimistic = !saved
      setSaved(optimistic)
      setSaveCount((prev) => (optimistic ? prev + 1 : Math.max(0, prev - 1)))

      try {
        const result = await saveVideo(videoId)
        setSaved(result.saved)
        setSaveCount(result.count)
        if (result.saved) trackEvent(videoId, 'video_saved')
      } catch (err) {
        setSaved(!optimistic)
        setSaveCount((prev) => (optimistic ? Math.max(0, prev - 1) : prev + 1))
        console.error('Save error:', err instanceof Error ? err.message : err)
      } finally {
        savePendingRef.current = false
      }
    },
    [saved, requireAuth]
  )

  return (
    <ActionRail
      videoId={item.id}
      likeCount={likeCount}
      commentCount={commentCount}
      saveCount={saveCount}
      isLiked={liked}
      isSaved={saved}
      muted={muted}
      onLike={() => void handleLike(item.id)}
      onSave={() => void handleSave(item.id)}
      onShare={onShare}
      onReport={onReport}
      onToggleMute={onToggleMute}
      onComments={onComments}
      onPrev={onPrev}
      onNext={onNext}
      canPrev={canPrev}
      canNext={canNext}
    />
  )
}
