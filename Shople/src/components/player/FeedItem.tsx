'use client'

import HlsPlayer from './HlsPlayer'
import SocialActions from '@/components/social/SocialActions'
import InfoPanel, { type InfoTab } from '@/components/feed/InfoPanel'
import { trackEvent } from '@/lib/analytics'
import { likeVideo, saveVideo } from '@/lib/api/social'
import { useRef, useState, useCallback } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import type { FeedItemData } from '@/types'

interface FeedItemProps extends FeedItemData {
  isActive: boolean
  onVisible: () => void
  onHidden: () => void
  /** Глобальный звук ленты */
  muted?: boolean
  onMutedChange?: (next: boolean, options?: { persist?: boolean }) => void
  onReport?: (videoId: string) => void
  onCommentsRequest?: () => void
  /** Управление плеером для горячих клавиш (только активный слайд) */
  controlsRef?: React.MutableRefObject<{ togglePlay: () => void } | null>
  onPrev?: () => void
  onNext?: () => void
  canPrev?: boolean
  canNext?: boolean
}

/**
 * Слайд ленты для мобильных (`< lg`): видео + поверх него кнопки
 * и bottom-sheet с товарами/комментариями.
 *
 * Десктопная версия живёт в VideoActions и InfoPanel — они не скроллятся с видео.
 */
export default function FeedItem(props: FeedItemProps) {
  const {
    id: videoId,
    hlsUrl,
    isActive,
    onVisible,
    onHidden,
    muted = false,
    onMutedChange,
    onReport,
    onCommentsRequest,
    controlsRef,
    onPrev,
    onNext,
    canPrev = false,
    canNext = false,
    authorId,
    authorName,
    authorUsername,
    authorAvatar,
    title,
    description,
    viewCount,
    thumbnailUrl,
    products = [],
    likeCount: initialLikes = 0,
    saveCount: initialSaves = 0,
    commentCount: initialComments = 0,
    isLiked: initialLiked = false,
    isSaved: initialSaved = false,
  } = props

  const [mobilePanel, setMobilePanel] = useState<InfoTab | null>(null)
  const [likeCount, setLikeCount] = useState(initialLikes)
  const [saveCount, setSaveCount] = useState(initialSaves)
  const [liked, setLiked] = useState(initialLiked)
  const [saved, setSaved] = useState(initialSaved)
  const [commentCount, setCommentCount] = useState(initialComments)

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
    async (id: string) => {
      if (likePendingRef.current) return
      likePendingRef.current = true

      if (!(await requireAuth())) {
        likePendingRef.current = false
        return
      }

      try {
        const result = await likeVideo(id)
        setLiked(result.liked)
        setLikeCount(result.count)
        if (result.liked) trackEvent(id, 'video_liked')
      } catch (err) {
        console.error('Like error:', err instanceof Error ? err.message : err)
      } finally {
        likePendingRef.current = false
      }
    },
    [requireAuth]
  )

  const handleSave = useCallback(
    async (id: string) => {
      if (savePendingRef.current) return
      savePendingRef.current = true

      if (!(await requireAuth())) {
        savePendingRef.current = false
        return
      }

      try {
        const result = await saveVideo(id)
        setSaved(result.saved)
        setSaveCount(result.count)
        if (result.saved) trackEvent(id, 'video_saved')
      } catch (err) {
        console.error('Save error:', err instanceof Error ? err.message : err)
      } finally {
        savePendingRef.current = false
      }
    },
    [requireAuth]
  )

  const handleShare = useCallback(
    (id: string) => {
      trackEvent(id, 'video_shared')
      if (typeof navigator !== 'undefined' && navigator.share) {
        navigator
          .share({ title: description || 'Shople', url: `${window.location.origin}/video/${id}` })
          .catch(() => {})
      }
    },
    [description]
  )

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      {/* Видео на весь слайд */}
      <div className="w-full h-full">
        <HlsPlayer
          hlsUrl={hlsUrl}
          isActive={isActive}
          onPlay={onVisible}
          onPause={onHidden}
          muted={muted}
          onMutedChange={onMutedChange}
          hideMuteButton
          controlsRef={controlsRef}
          poster={thumbnailUrl}
        />
      </div>

      {/* Описание — оверлей снизу, внутри «экрана телефона» */}
      <div className="absolute bottom-0 left-0 right-0 p-4 pb-24 lg:pb-5 bg-gradient-to-t from-black/80 to-transparent pointer-events-none">
        <p className="text-white text-sm font-medium line-clamp-2">
          {description || authorName || ''}
        </p>
        <p className="text-white/60 text-xs mt-1">
          {(viewCount ?? 0).toLocaleString('ru-RU')} просмотров
        </p>
      </div>

      {/* Кнопки поверх видео — только на мобильных */}
      <div className="lg:hidden absolute right-1.5 bottom-24 z-20 scale-[0.8] origin-bottom-right">
        <SocialActions
          videoId={videoId}
          likeCount={likeCount}
          commentCount={commentCount}
          saveCount={saveCount}
          isLiked={liked}
          isSaved={saved}
          muted={muted}
          onToggleMute={() => onMutedChange?.(!muted)}
          onLike={handleLike}
          onSave={handleSave}
          onShare={handleShare}
          onReport={onReport}
          onPrev={onPrev}
          onNext={onNext}
          canPrev={canPrev}
          canNext={canNext}
        />
      </div>

      {/* Мобильные кнопки «Товары / Комментарии» — открывают лист снизу */}
      <div className="lg:hidden absolute inset-x-0 bottom-20 z-20 flex justify-center gap-2 px-4">
        {products.length > 0 && (
          <button
            onClick={() => setMobilePanel(mobilePanel === 'products' ? null : 'products')}
            className="px-4 py-2 rounded-full bg-white/15 backdrop-blur-md border border-white/10 text-white text-xs font-medium"
          >
            🛍️ Товары {products.length > 1 ? `(${products.length})` : ''}
          </button>
        )}
        <button
          onClick={() => {
            onCommentsRequest?.()
            setMobilePanel(mobilePanel === 'comments' ? null : 'comments')
          }}
          className="px-4 py-2 rounded-full bg-white/15 backdrop-blur-md border border-white/10 text-white text-xs font-medium"
        >
          💬 Комментарии {commentCount > 0 ? `(${commentCount})` : ''}
        </button>
      </div>

      {/* Bottom-sheet: автор, товары, комментарии */}
      {mobilePanel && (
        <div className="lg:hidden absolute inset-x-0 bottom-0 z-30 max-h-[72vh] rounded-t-3xl bg-black/90 backdrop-blur-2xl border-t border-white/10 p-3">
          <div className="flex justify-end mb-2">
            <button
              onClick={() => setMobilePanel(null)}
              className="w-8 h-8 rounded-full bg-white/10 text-white/70 flex items-center justify-center"
              aria-label="Закрыть панель"
            >
              ✕
            </button>
          </div>

          <InfoPanel
            videoId={videoId}
            authorId={authorId}
            authorName={authorName}
            authorUsername={authorUsername}
            authorAvatar={authorAvatar}
            products={products}
            commentCount={commentCount}
            activeTab={mobilePanel}
            onTabChange={setMobilePanel}
            onCommentCountChange={setCommentCount}
          />
        </div>
      )}
    </div>
  )
}
