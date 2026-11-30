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
    onPrev,
    onNext,
    canPrev = false,
    canNext = false,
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

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      {/* Видео на весь слайд */}
      <div className="w-full h-full">
        <HlsPlayer
          hlsUrl={hlsUrl}
          isActive={isActive}
          preload={isActive ? 'auto' : 'metadata'}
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

      {/* Кнопки поверх видео — только на мобильных */}
      <div className="lg:hidden absolute right-1.5 bottom-24 z-20 scale-[0.8] origin-bottom-right">
        <SocialActions
          videoId={videoId}
          likeCount={likes}
          commentCount={commentCount}
          saveCount={saves}
          isLiked={liked}
          isSaved={saved}
          muted={muted}
          onToggleMute={() => onMutedChange?.(!muted)}
          onLike={() => void toggleLike()}
          onSave={() => void toggleSave()}
          onShare={(id) => void share(id, description ?? undefined)}
          onComments={openComments}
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
            aria-expanded={mobilePanel === 'products'}
            className="px-4 py-2 rounded-full bg-white/15 backdrop-blur-md border border-white/10 text-white text-xs font-medium"
          >
            🛍️ Товары {products.length > 1 ? `(${products.length})` : ''}
          </button>
        )}
        <button
          onClick={openComments}
          aria-expanded={mobilePanel === 'comments'}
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
