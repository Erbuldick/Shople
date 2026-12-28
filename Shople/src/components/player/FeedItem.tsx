'use client'

import HlsPlayer from './HlsPlayer'
import SocialActions from '@/components/social/SocialActions'
import InfoPanel, { type InfoTab } from '@/components/feed/InfoPanel'
import { useVideoReactions } from '@/hooks/useVideoReactions'
import { useShareVideo } from '@/hooks/useShareVideo'
import { registerView } from '@/lib/api/views'
import { plural, PLURAL_FORMS } from '@/lib/plural'
import { useEffect, useState } from 'react'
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
    authorId,
    authorName,
    authorUsername,
    authorAvatar,
    description,
    viewCount,
    thumbnailUrl,
    products = [],
    commentCount: initialComments = 0,
    likeCount,
    saveCount,
    isLiked,
    isSaved,
  } = props

  const [mobilePanel, setMobilePanel] = useState<InfoTab | null>(null)
  const [commentCount, setCommentCount] = useState(initialComments)

  // Пока открыт лист, лента не должна листаться: жест уходит во внутренний список.
  useEffect(() => {
    if (!mobilePanel || !isActive) return
    const scroller = document.querySelector<HTMLElement>('[data-testid="feed-scroller"]')
    if (!scroller) return

    const lockedTop = scroller.scrollTop
    const previousOverflow = scroller.style.overflowY
    const previousSnap = scroller.style.scrollSnapType
    scroller.setAttribute('data-feed-locked', 'true')
    scroller.style.overflowY = 'hidden'
    scroller.style.scrollSnapType = 'none'

    const keepPosition = () => {
      if (scroller.scrollTop !== lockedTop) scroller.scrollTop = lockedTop
    }
    scroller.addEventListener('scroll', keepPosition)

    return () => {
      scroller.removeEventListener('scroll', keepPosition)
      scroller.removeAttribute('data-feed-locked')
      scroller.style.overflowY = previousOverflow
      scroller.style.scrollSnapType = previousSnap
    }
  }, [mobilePanel, isActive])

  const { liked, saved, likeCount: likes, saveCount: saves, toggleLike, toggleSave } =
    useVideoReactions({ id: videoId, likeCount, saveCount, isLiked, isSaved })

  const { share } = useShareVideo()

  // Просмотр учитывается один раз за сессию и только для активного слайда.
  // Раньше `registerView` не вызывался вообще — счётчик просмотров не рос.
  useEffect(() => {
    if (!isActive) return
    void registerView(videoId)
  }, [isActive, videoId])

  const openComments = () => {
    onCommentsRequest?.()
    setMobilePanel((prev) => (prev === 'comments' ? null : 'comments'))
  }

  const openProducts = () => {
    setMobilePanel((prev) => (prev === 'products' ? null : 'products'))
  }

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      {/* Видео на весь слайд */}
      <div className="w-full h-full">
        <HlsPlayer
          hlsUrl={hlsUrl}
          isActive={isActive}
          preload={isActive ? 'auto' : 'none'}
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
          {(viewCount ?? 0).toLocaleString('ru-RU')} {plural(viewCount ?? 0, PLURAL_FORMS.views)}
        </p>
      </div>

      {/* Кнопки поверх видео — только на мобильных, без кружков */}
      <div className={`lg:hidden absolute right-2 top-1/2 z-20 -translate-y-1/2 ${mobilePanel ? 'invisible' : ''}`}>
        <SocialActions
          videoId={videoId}
          likeCount={likes}
          commentCount={commentCount}
          saveCount={saves}
          isLiked={liked}
          isSaved={saved}
          productCount={products.length}
          plain
          onLike={() => void toggleLike()}
          onSave={() => void toggleSave()}
          onShare={(id) => void share(id, description ?? undefined)}
          onComments={openComments}
          onProducts={products.length > 0 ? openProducts : undefined}
          onReport={onReport}
        />
      </div>

      {/* Bottom-sheet: автор, товары, комментарии */}
      {mobilePanel && (
        <div
          className="lg:hidden absolute inset-x-0 bottom-0 z-30 flex h-[72vh] flex-col rounded-t-3xl bg-black/90 backdrop-blur-2xl border-t border-white/10 p-3"
          onTouchMove={(event) => event.stopPropagation()}
          onWheel={(event) => event.stopPropagation()}
        >
          <div className="flex justify-end mb-2 shrink-0">
            <button
              onClick={() => setMobilePanel(null)}
              className="w-8 h-8 rounded-full bg-white/10 text-white/70 flex items-center justify-center"
              aria-label="Закрыть панель"
            >
              ✕
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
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
        </div>
      )}
    </div>
  )
}
