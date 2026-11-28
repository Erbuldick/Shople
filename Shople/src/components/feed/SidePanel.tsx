'use client'

import { useCallback, useRef, useState } from 'react'
import ActionRail from './ActionRail'
import InfoPanel, { type InfoTab, type InfoPanelProduct } from './InfoPanel'
import { trackEvent } from '@/lib/analytics'
import { likeVideo, saveVideo } from '@/lib/api/social'
import { createBrowserClient } from '@/lib/supabase/client'

export interface SidePanelItem {
  id: string
  authorId?: string
  authorName?: string
  authorUsername?: string | null
  authorAvatar?: string | null
  products: InfoPanelProduct[]
  likeCount: number
  saveCount: number
  commentCount: number
  isLiked: boolean
  isSaved: boolean
}

interface SidePanelProps {
  item: SidePanelItem
  muted: boolean
  onToggleMute: () => void
  onShare: (videoId: string) => void
  onReport: (videoId: string) => void
  onPrev?: () => void
  onNext?: () => void
  canPrev?: boolean
  canNext?: boolean
}

/**
 * Фиксированная правая зона десктопной ленты: кнопки + информация активного видео.
 * Родитель задаёт `key={item.id}`, поэтому состояние сбрасывается при листании.
 */
export default function SidePanel({
  item,
  muted,
  onToggleMute,
  onShare,
  onReport,
  onPrev,
  onNext,
  canPrev = false,
  canNext = false,
}: SidePanelProps) {
  const [liked, setLiked] = useState(item.isLiked)
  const [saved, setSaved] = useState(item.isSaved)
  const [likeCount, setLikeCount] = useState(item.likeCount)
  const [saveCount, setSaveCount] = useState(item.saveCount)
  const [commentCount, setCommentCount] = useState(item.commentCount)
  const [activeTab, setActiveTab] = useState<InfoTab>(
    item.products.length > 0 ? 'products' : 'comments'
  )

  // Быстрые двойные клики не должны гонять параллельные запросы
  const likePendingRef = useRef(false)
  const savePendingRef = useRef(false)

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

      // Оптимистично — чтобы интерфейс не ждал сети
      const optimistic = !liked
      setLiked(optimistic)
      setLikeCount((prev) => (optimistic ? prev + 1 : Math.max(0, prev - 1)))

      try {
        const result = await likeVideo(videoId)
        setLiked(result.liked)
        setLikeCount(result.count)
        if (result.liked) trackEvent(videoId, 'video_liked')
      } catch (err) {
        // Откат к фактическому состоянию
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
    <aside
      data-testid="side-panel"
      className="panel-fade hidden lg:flex flex-shrink-0 h-full items-stretch gap-4 pl-2"
    >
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
        onComments={() => setActiveTab('comments')}
        onPrev={onPrev}
        onNext={onNext}
        canPrev={canPrev}
        canNext={canNext}
      />

      <div className="w-[320px] xl:w-[360px] min-w-0 h-full py-2 pr-2">
        <InfoPanel
          videoId={item.id}
          authorId={item.authorId}
          authorName={item.authorName}
          authorUsername={item.authorUsername}
          authorAvatar={item.authorAvatar}
          products={item.products}
          commentCount={commentCount}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onCommentCountChange={setCommentCount}
        />
      </div>
    </aside>
  )
}
