'use client'

import { useCallback, useRef, useState } from 'react'
import VideoScroller from './VideoScroller'
import VideoActions from './VideoActions'
import InfoPanel, { type InfoTab } from './InfoPanel'
import ReportModal from '@/components/ui/ReportModal'
import { useFeedSound } from '@/hooks/useFeedSound'
import { useFeedHotkeys } from '@/hooks/useFeedHotkeys'
import { useFeedPagination } from '@/hooks/useFeedPagination'
import { useShareVideo } from '@/hooks/useShareVideo'
import { trackEvent } from '@/lib/analytics'
import type { FeedItemData } from '@/types'

interface FeedStageProps {
  items: FeedItemData[]
  initialNextOffset?: number | null
  sort?: 'recent' | 'trending'
}

/**
 * Сцена ленты: слева скроллер видео, справа фиксированная панель.
 * Листается только видео; панель остаётся на месте и меняет содержимое.
 */
export default function FeedStage({ items: initialItems, initialNextOffset = null, sort = 'recent' }: FeedStageProps) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [reportVideoId, setReportVideoId] = useState<string | null>(null)
  // Вкладка запоминается для конкретного видео. Пока её нет — берём
  // вкладку по умолчанию из данных, без промежуточного рендера с чужой
  // вкладкой (эффект успевал показать «Товаров пока нет» и тут же
  // переключиться на комментарии).
  const [tabSelection, setTabSelection] = useState<{ videoId: string; tab: InfoTab } | null>(null)
  // Счётчики комментариев по id: при листании не показываем счётчик
  // предыдущего видео, пока не пришёл ответ.
  const [commentCounts, setCommentCounts] = useState<Record<string, number>>(() =>
    initialItems[0] ? { [initialItems[0].id]: initialItems[0].commentCount ?? 0 } : {}
  )

  const scrollToRef = useRef<((index: number) => void) | null>(null)
  const playerControlsRef = useRef<{ togglePlay: () => void } | null>(null)

  const { items, nextOffset } = useFeedPagination({
    initialItems,
    initialNextOffset,
    sort,
    activeIndex,
  })

  const { muted, setMuted, toggleMute } = useFeedSound()
  const { share, notice } = useShareVideo()

  const activeItem = items[activeIndex]
  const activeTab: InfoTab = activeItem
    ? tabSelection?.videoId === activeItem.id
      ? tabSelection.tab
      : (activeItem.products?.length ?? 0) > 0
        ? 'products'
        : 'comments'
    : 'comments'
  const commentCount = activeItem
    ? commentCounts[activeItem.id] ?? activeItem.commentCount ?? 0
    : 0

  const handleTabChange = useCallback(
    (tab: InfoTab) => {
      if (!activeItem) return
      setTabSelection({ videoId: activeItem.id, tab })
    },
    [activeItem]
  )

  const handleCommentCountChange = useCallback(
    (count: number) => {
      if (!activeItem) return
      setCommentCounts((prev) =>
        prev[activeItem.id] === count ? prev : { ...prev, [activeItem.id]: count }
      )
    },
    [activeItem]
  )

  const handleShare = useCallback(
    (videoId: string) => {
      trackEvent(videoId, 'video_shared')
      void share(videoId, 'Shople')
    },
    [share]
  )

  useFeedHotkeys({
    onNext: () => scrollToRef.current?.(activeIndex + 1),
    onPrev: () => scrollToRef.current?.(activeIndex - 1),
    onToggleMute: toggleMute,
    onTogglePlay: () => playerControlsRef.current?.togglePlay(),
  })

  return (
    <div className="flex h-dvh w-full bg-black">
      {/* Центр: кадр 9:16 целиком помещается в окно, поля остаются чёрными */}
      <div className="flex flex-1 min-w-0 items-center justify-center lg:gap-4 lg:px-4">
        <div
          data-testid="feed-frame"
          className="relative aspect-[9/16] h-[min(100dvh,calc(100vw*16/9))] w-[min(100vw,calc(100dvh*9/16))] overflow-hidden bg-black lg:h-[calc(100vh-2rem)] lg:w-auto lg:flex-shrink-0 lg:rounded-[2.5rem] lg:shadow-2xl"
        >
          <VideoScroller
            items={items}
            activeIndex={activeIndex}
            onActiveChange={setActiveIndex}
            muted={muted}
            onMutedChange={setMuted}
            onReport={setReportVideoId}
            scrollToRef={scrollToRef}
            playerControlsRef={playerControlsRef}
          />
        </div>

        {activeItem && (
          <div className="hidden lg:flex h-[calc(100vh-2rem)] flex-shrink-0">
            {/* key: при листании состояние лайка/сохранения относится к своему видео.
                Без него ответ по предыдущему видео попадал в счётчики нового. */}
            <VideoActions
              key={activeItem.id}
              item={{
                id: activeItem.id,
                likeCount: activeItem.likeCount ?? 0,
                saveCount: activeItem.saveCount ?? 0,
                isLiked: activeItem.isLiked ?? false,
                isSaved: activeItem.isSaved ?? false,
              }}
              commentCount={commentCount}
              muted={muted}
              onToggleMute={toggleMute}
              onShare={handleShare}
              onReport={setReportVideoId}
              onComments={() => handleTabChange('comments')}
              onPrev={() => scrollToRef.current?.(activeIndex - 1)}
              onNext={() => scrollToRef.current?.(activeIndex + 1)}
              canPrev={activeIndex > 0}
              canNext={activeIndex < items.length - 1 || nextOffset !== null}
            />
          </div>
        )}
      </div>

      {/* Правый край экрана: автор, товары, комментарии */}
      {activeItem && (
        <div className="hidden lg:flex h-[calc(100vh-2rem)] w-[320px] xl:w-[360px] flex-shrink-0 my-4 mr-4 min-w-0">
          <InfoPanel
            videoId={activeItem.id}
            authorId={activeItem.authorId}
            authorName={activeItem.authorName}
            authorUsername={activeItem.authorUsername}
            authorAvatar={activeItem.authorAvatar}
            products={activeItem.products ?? []}
            commentCount={commentCount}
            activeTab={activeTab}
            onTabChange={handleTabChange}
            onCommentCountChange={handleCommentCountChange}
          />
        </div>
      )}

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[110] px-4 py-2 rounded-full bg-white/15 backdrop-blur-md border border-white/10 text-white text-sm shadow-2xl"
        >
          {notice}
        </div>
      )}

      <ReportModal
        open={reportVideoId !== null}
        videoId={reportVideoId ?? ''}
        onClose={() => setReportVideoId(null)}
      />
    </div>
  )
}
